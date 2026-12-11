package vn.toantrung.led;

import static org.junit.Assert.*;

import android.content.Context;
import java.io.*;
import java.nio.file.*;
import java.security.MessageDigest;
import java.time.*;
import org.json.*;
import org.junit.*;
import org.junit.runner.RunWith;
import org.robolectric.*;
import org.robolectric.annotation.Config;
import org.robolectric.annotation.SQLiteMode;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 28)
@SQLiteMode(SQLiteMode.Mode.NATIVE)
public class OfflineTest {
  Context context;
  LocalStore store;

  @Before
  public void setup() {
    context = RuntimeEnvironment.getApplication();
    context.deleteDatabase("led-control.db");
    store = new LocalStore(context);
  }

  @After
  public void teardown() {
    store.close();
  }

  private JSONObject file(String value) throws Exception {
    byte[] bytes = value.getBytes("UTF-8");
    return Link.obj(
        "ID",
        value,
        "SHA",
        LocalStore.hex(MessageDigest.getInstance("SHA-256").digest(bytes)),
        "Bytes",
        bytes.length,
        "Kind",
        "video");
  }

  private void stage(JSONObject f, String actual) throws Exception {
    File tmp = new File(store.cache, "new.part");
    byte[] bytes = actual.getBytes("UTF-8");
    Files.write(tmp.toPath(), bytes);
    LocalStore.accept(
        tmp, store.file(f), f, bytes.length, MessageDigest.getInstance("SHA-256").digest(bytes));
  }

  private JSONObject manifest(long version, JSONObject f) {
    return Link.obj(
        "Version",
        version,
        "Files",
        Link.obj(f.optString("ID"), f),
        "Config",
        Link.obj("Zone", "Asia/Ho_Chi_Minh"),
        "Plan",
        Link.obj(
            "Lists", new JSONArray(), "Slots", new JSONArray(), "Fallback", f.optString("ID")));
  }

  @Test
  public void corruptionPreservesActiveAfterReopen() throws Exception {
    JSONObject a = file("alpha"), b = file("bravo");
    stage(a, "alpha");
    store.activate(manifest(1, a));
    try {
      stage(b, "bravX");
      fail();
    } catch (IOException expected) {
    }
    try {
      store.activate(manifest(2, b));
      fail();
    } catch (IOException expected) {
    }
    store.close();
    store = new LocalStore(context);
    assertEquals(1, store.get("active").getLong("Version"));
    assertTrue(LocalStore.verified(store.file(a), a));
    stage(b, "bravo");
    store.activate(manifest(2, b));
    store.activate(manifest(1, a));
    assertEquals(2, store.get("active").getLong("Version"));
  }

  @Test
  public void offlineExpiryAndNotice() throws Exception {
    JSONObject f = file("spot"), n = file("notice");
    JSONObject m = manifest(3, f), notice = Link.obj("id", "n", "until", 2000, "file", n);
    assertEquals("n", Rules.choose(m, notice, "box", 1999).notice);
    assertEquals("spot", Rules.choose(m, notice, "box", 2000).entries.get(0).id());
    f.put("ValidUntil", 2600);
    assertTrue(Rules.choose(m, notice, "box", 2600).entries.isEmpty());
    assertTrue(Rules.choose(m, notice, "box", 0).entries.isEmpty());
  }

  @Test
  public void overnightAtBoundary() throws Exception {
    JSONObject s =
        Link.obj(
            "ID",
            "s",
            "Box",
            "",
            "Start",
            "22:00",
            "End",
            "02:00",
            "First",
            "2026-12-07",
            "Last",
            "2026-12-07",
            "Days",
            new JSONArray().put(1));
    JSONObject p = Link.obj("Slots", new JSONArray().put(s));
    ZonedDateTime t = ZonedDateTime.parse("2026-12-08T01:59:00+07:00[Asia/Ho_Chi_Minh]");
    assertNotNull(Rules.winner(p, "A", t));
    assertNull(Rules.winner(p, "A", t.plusMinutes(1)));
  }

  @Test
  public void downloadWindowHasExclusiveEnd() {
    JSONObject c = Link.obj("Zone", "Asia/Ho_Chi_Minh", "From", "22:00", "To", "02:00");
    long t = OffsetDateTime.parse("2026-12-08T01:59:00+07:00").toInstant().toEpochMilli();
    assertTrue(Rules.window(c, t));
    assertFalse(Rules.window(c, t + 60000));
  }

  @Test
  public void powerLossLeavesUnknownUntilAcknowledged() throws Exception {
    JSONObject event = Link.obj("ID", "run1", "Outcome", "unknown", "Played", 3200);
    store.event(event, true);
    assertEquals(0, store.pending().length());
    store.close();
    store = new LocalStore(context);
    store.recover();
    JSONArray batch = store.pending();
    assertEquals("unknown", batch.getJSONObject(0).getString("Outcome"));
    assertEquals(3200, batch.getJSONObject(0).getInt("Played"));
    assertEquals(1, store.pending().length());
    store.confirm(batch);
    assertEquals(0, store.pending().length());
  }
}

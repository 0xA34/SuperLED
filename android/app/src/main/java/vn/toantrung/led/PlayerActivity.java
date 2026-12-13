package vn.toantrung.led;

import android.app.*;
import android.content.SharedPreferences;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.widget.*;
import androidx.annotation.OptIn;
import androidx.media3.common.*;
import androidx.media3.common.util.UnstableApi;
import androidx.media3.exoplayer.*;
import androidx.media3.ui.*;
import java.util.*;
import org.json.*;
import vn.toantrung.led.ui.BoxStatus;
import vn.toantrung.led.ui.PlaySource;
import vn.toantrung.led.ui.PlayerScreens;
import vn.toantrung.led.ui.SyncState;

/**
 * Playback, proof-of-play and test patterns. Everything drawn over the video (server address,
 * pairing code, idle screen, info panel) lives in Kotlin in {@code ui/PlayerScreens}; this
 * activity only gathers a {@link BoxStatus} for it on every frame.
 */
public class PlayerActivity extends Activity implements Link.Listener, PlayerScreens.Actions {
  private final Handler handler = new Handler(Looper.getMainLooper());
  private FrameLayout root;
  private PlayerView surface;
  private PlayerScreens screens;
  private Pattern pattern;
  private LocalStore store;
  private Link link;
  private ExoPlayer player;
  private Rules.Selection selected = new Rules.Selection();
  private String key = "", appVersion = "";
  // Last pairing code from the server and when it arrived (elapsedRealtime).
  private volatile String pairCode = "";
  private volatile long pairCodeAt;
  private JSONObject device;
  private long deviceAt;
  private int bootCount, pressedKey = -1;
  private long testUntil, lastTick, played;
  private JSONObject event;
  private boolean changing, visible;
  private final Runnable loop =
      new Runnable() {
        public void run() {
          if (visible) {
            evaluate();
            handler.postDelayed(this, 450);
          }
        }
      };

  // setKeepContentOnPlayerReset and RESIZE_MODE_FIT are Media3 @UnstableApi.
  @OptIn(markerClass = UnstableApi.class)
  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().getDecorView().setSystemUiVisibility(5894);
    root = new FrameLayout(this);
    root.setBackgroundColor(Color.BLACK);
    surface = new PlayerView(this);
    surface.setUseController(false);
    surface.setKeepContentOnPlayerReset(true);
    surface.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
    root.addView(surface);
    // Idle, pairing and info screens go above the video, the test pattern above them.
    screens = new PlayerScreens(this, root, this);
    screens.touch(surface);
    pattern = new Pattern();
    pattern.setVisibility(View.GONE);
    root.addView(pattern);
    pattern.setOnClickListener(v -> stopTest());
    setContentView(root);
    store = new LocalStore(this);
    store.recover();
    bootCount = Settings.Global.getInt(getContentResolver(), Settings.Global.BOOT_COUNT, -1);
    try {
      appVersion = getPackageManager().getPackageInfo(getPackageName(), 0).versionName;
    } catch (Exception ignored) {
    }
    String url = getSharedPreferences("led", 0).getString("url", "");
    if (url.isEmpty()) screens.showSetup("", false);
    else connect(url);
  }

  private void setup() {
    String url = getSharedPreferences("led", 0).getString("url", "");
    screens.showSetup(url, !url.isEmpty());
  }

  @Override
  public void openTools() {
    tools();
  }

  @Override
  public void submitServer(String raw) {
    String url = raw.trim().replaceAll("/+$", "");
    if (!validUrl(url)) {
      screens.setupError(getString(R.string.setup_invalid));
      return;
    }
    String old = getSharedPreferences("led", 0).getString("url", "");
    if (!url.equals(old) && !old.isEmpty()) {
      new AlertDialog.Builder(this)
          .setMessage(R.string.setup_change_warning)
          .setNegativeButton(R.string.setup_keep, null)
          .setPositiveButton(
              R.string.setup_change,
              (a, b) -> {
                if (link != null) link.close();
                store.clear();
                getSharedPreferences("led", 0).edit().clear().commit();
                screens.hideSetup();
                connect(url);
              })
          .show();
    } else {
      screens.hideSetup();
      connect(url);
    }
  }

  private boolean validUrl(String url) {
    try {
      java.net.URI uri = new java.net.URI(url);
      return uri.getHost() != null
          && uri.getUserInfo() == null
          && uri.getQuery() == null
          && uri.getFragment() == null
          && ("https".equals(uri.getScheme())
              || "http".equals(uri.getScheme()) && getPackageName().endsWith(".pilot"));
    } catch (Exception e) {
      return false;
    }
  }

  private void connect(String url) {
    if (link != null) link.close();
    getSharedPreferences("led", 0).edit().putString("url", url).commit();
    link = new Link(this, store, url, this);
    key = "";
    pairCode = "";
    pairCodeAt = 0;
    device = null;
    link.start();
    changed();
  }

  public void changed() {
    runOnUiThread(
        () -> {
          if (visible) evaluate();
        });
  }

  /** Link sends "code\nname · IP · SDK"; only the code is kept, the screen shows the rest itself. */
  public void pairing(String text) {
    String code = text == null ? "" : text.split("\n", 2)[0].trim();
    if (!code.equals(pairCode)) {
      pairCode = code;
      pairCodeAt = SystemClock.elapsedRealtime();
    }
    changed();
  }

  private void tools() {
    new AlertDialog.Builder(this)
        .setTitle("Công cụ tại màn hình")
        .setItems(
            new String[] {
              "Mẫu đỏ",
              "Mẫu lục",
              "Mẫu lam",
              "Lưới, vòng tròn và bốn góc",
              "Thông tin thiết bị",
              "Địa chỉ máy chủ",
              "Tiếp tục phát"
            },
            (d, i) -> {
              if (i < 4) {
                finishEvent("interrupted");
                if (player != null) player.pause();
                screens.hideInfo();
                testUntil = SystemClock.elapsedRealtime() + 60000;
                pattern.mode = i;
                pattern.setVisibility(View.VISIBLE);
                pattern.invalidate();
              } else if (i == 4) screens.showInfo();
              else if (i == 5) setup();
              else stopTest();
            })
        .show();
  }

  @Override
  public boolean onKeyDown(int code, KeyEvent e) {
    // Remember keys pressed outside the server screen, so the Enter that submits the address
    // does not open the tools when it is released.
    if (!screens.isSetupVisible()) pressedKey = code;
    return super.onKeyDown(code, e);
  }

  @Override
  public boolean onKeyUp(int code, KeyEvent e) {
    boolean ours = code == pressedKey;
    pressedKey = -1;
    if (!ours || screens.isSetupVisible()) return super.onKeyUp(code, e);
    if (testUntil > 0) {
      stopTest();
      return true;
    }
    if (code == KeyEvent.KEYCODE_INFO) {
      screens.toggleInfo();
      return true;
    }
    if (code == KeyEvent.KEYCODE_MENU
        || code == KeyEvent.KEYCODE_DPAD_CENTER
        || code == KeyEvent.KEYCODE_ENTER) {
      tools();
      return true;
    }
    return super.onKeyUp(code, e);
  }

  public void onBackPressed() {
    if (testUntil > 0) stopTest();
    else if (!screens.onBack()) tools();
  }

  private void stopTest() {
    testUntil = 0;
    pattern.setVisibility(View.GONE);
    key = "";
    evaluate();
  }

  private void makePlayer() {
    player = new ExoPlayer.Builder(this).build();
    surface.setPlayer(player);
    player.setRepeatMode(Player.REPEAT_MODE_ALL);
    player.addListener(
        new Player.Listener() {
          @Override
          public void onMediaItemTransition(MediaItem item, int reason) {
            if (changing) return;
            finishEvent(
                reason == Player.MEDIA_ITEM_TRANSITION_REASON_AUTO
                        || reason == Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT
                    ? "complete"
                    : "interrupted");
            if (player != null && player.isPlaying()) begin();
          }

          @Override
          public void onIsPlayingChanged(boolean yes) {
            track();
            if (yes) begin();
          }

          @Override
          public void onPlayerError(PlaybackException ex) {
            finishEvent("error");
            if (link != null) link.error = ex.getErrorCodeName();
            handler.postDelayed(
                () -> {
                  if (!visible || player == null) return;
                  if (player.getMediaItemCount() > 1) player.seekToNextMediaItem();
                  player.prepare();
                  player.play();
                },
                1500);
          }
        });
  }

  private void begin() {
    if (changing
        || testUntil > 0
        || event != null
        || link == null
        || player == null
        || !player.isPlaying()) return;
    int i = player.getCurrentMediaItemIndex();
    if (i < 0 || i >= selected.entries.size()) return;
    Rules.Entry entry = selected.entries.get(i);
    long now = link.now();
    if (now == 0) return;
    lastTick = SystemClock.elapsedRealtime();
    played = 0;
    event =
        Link.obj(
            "ID",
            UUID.randomUUID().toString(),
            "Media",
            entry.id(),
            "Campaign",
            entry.file.optString("Tag"),
            "Outcome",
            "unknown",
            "Version",
            selected.version,
            "Started",
            now,
            "Played",
            0);
    store.event(event, true);
    link.playing = entry.file.optString("Name");
    if (!selected.notice.isEmpty()) link.ack(selected.notice, "playing");
  }

  private void track() {
    long t = SystemClock.elapsedRealtime();
    if (event != null) {
      if (player != null && player.isPlaying() && lastTick > 0) played += Math.max(0, t - lastTick);
      try {
        event.put("Played", played);
      } catch (JSONException ignored) {
      }
      store.event(event, true);
    }
    lastTick = t;
  }

  private void finishEvent(String why) {
    if (event == null) return;
    track();
    try {
      event.put("Outcome", why);
    } catch (JSONException ignored) {
    }
    store.event(event, false);
    event = null;
    played = 0;
  }

  // MediaItem.Builder.setImageDurationMs is Media3 @UnstableApi.
  @OptIn(markerClass = UnstableApi.class)
  private void evaluate() {
    if (!visible || link == null || player == null) return;
    if (testUntil > 0) {
      if (SystemClock.elapsedRealtime() >= testUntil) stopTest();
      return;
    }
    track();
    boolean paired = !link.token.isEmpty();
    if (paired && !pairCode.isEmpty()) {
      pairCode = "";
      pairCodeAt = 0;
    }
    Rules.Selection next =
        paired
            ? Rules.choose(link.active, link.notice, link.box, link.now())
            : new Rules.Selection();
    String nextKey = (paired ? "yes/" : "no/") + next.key;
    if (!nextKey.equals(key)) {
      finishEvent("interrupted");
      if (!selected.notice.isEmpty() && !selected.notice.equals(next.notice))
        link.ack(selected.notice, "ended");
      changing = true;
      selected = next;
      key = nextKey;
      link.playing = "";
      ArrayList<MediaItem> media = new ArrayList<>();
      for (Rules.Entry f : next.entries) {
        MediaItem.Builder b =
            new MediaItem.Builder().setUri(Uri.fromFile(store.file(f.file))).setMediaId(f.id());
        if ("image".equals(f.file.optString("Kind")))
          b.setImageDurationMs(f.seconds * 1000L).setMimeType("image/png");
        media.add(b.build());
      }
      player.setMediaItems(media, true);
      if (!media.isEmpty()) {
        player.prepare();
        player.play();
      } else player.stop();
      changing = false;
    }
    screens.render(status(paired));
    if (!selected.entries.isEmpty() && player.isPlaying()) begin();
  }

  /** Snapshot of Link and LocalStore for the screens. */
  private BoxStatus status(boolean paired) {
    BoxStatus s = new BoxStatus();
    long elapsed = SystemClock.elapsedRealtime();
    if (device == null || elapsed - deviceAt > 10000) {
      device = link.meta(); // the same Name, IP, SDK and Size the admin sees when pairing
      deviceAt = elapsed;
    }
    s.server = link.base;
    s.deviceName = device.optString("Name");
    s.ip = device.optString("IP");
    s.sdk = device.optString("SDK");
    s.screenSize = device.optString("Size");
    s.appVersion = appVersion;
    s.paired = paired;
    s.boxId = link.box;
    s.pairingCode = pairCode;
    s.pairingCodeAgeMs = pairCodeAt == 0 ? 0 : elapsed - pairCodeAt;
    // One drop is normal (the server closes the pairing socket when a code expires); two in a row
    // without a successful connection means the server cannot be reached.
    s.serverUnreachable = link.wsFailures >= 2;
    s.sync = SyncState.of(link.state);
    s.syncError = link.error;
    s.lastContactAgoMs = lastContact();
    JSONObject active = link.active;
    s.activeVersion = active == null ? null : active.optLong("Version");
    s.receivedVersion = link.received;
    s.planEmpty = planEmpty(active);
    long now = link.now();
    s.trustedNowMs = now == 0 ? null : now;
    JSONObject config = active == null ? null : active.optJSONObject("Config");
    if (config != null) s.zone = config.optString("Zone", BoxStatus.DEFAULT_ZONE);
    int count = selected.entries.size();
    if (count > 0) {
      int i = Math.max(0, Math.min(count - 1, player.getCurrentMediaItemIndex()));
      s.playingCount = count;
      s.playingIndex = i + 1;
      s.playingName = selected.entries.get(i).file.optString("Name");
      if (!selected.notice.isEmpty()) {
        s.source = PlaySource.NOTICE;
        JSONObject n = link.notice;
        s.noticeUntilMs = n == null ? 0 : n.optLong("until");
      } else {
        JSONObject slot = slotOf(selected.key, active);
        if (slot == null) s.source = PlaySource.FALLBACK;
        else {
          s.source = slot.optString("Box").isEmpty() ? PlaySource.UNIT_SLOT : PlaySource.BOX_SLOT;
          s.sourceName = slot.optString("Name");
        }
      }
    }
    s.freeBytes = store.cache.getUsableSpace();
    return s;
  }

  /** Time since the last heartbeat the server answered (Link.clock), null if none since boot. */
  private Long lastContact() {
    SharedPreferences p = getSharedPreferences("led", 0);
    long at = p.getLong("at", 0);
    if (at == 0 || bootCount < 0 || p.getInt("boot", -2) != bootCount) return null;
    long ago = SystemClock.elapsedRealtime() - at;
    return ago < 0 ? null : ago;
  }

  private static boolean planEmpty(JSONObject manifest) {
    JSONObject plan = manifest == null ? null : manifest.optJSONObject("Plan");
    if (plan == null) return true;
    JSONArray slots = plan.optJSONArray("Slots");
    return (slots == null || slots.length() == 0) && plan.optString("Fallback").isEmpty();
  }

  /** The slot behind a selection key ("version/slotId/media..."), null for the fallback. */
  private static JSONObject slotOf(String selectionKey, JSONObject manifest) {
    String[] parts = selectionKey.split("/");
    if (parts.length < 2 || "default".equals(parts[1]) || manifest == null) return null;
    JSONObject plan = manifest.optJSONObject("Plan");
    JSONArray slots = plan == null ? null : plan.optJSONArray("Slots");
    for (int i = 0; slots != null && i < slots.length(); i++) {
      JSONObject slot = slots.optJSONObject(i);
      if (slot != null && parts[1].equals(slot.optString("ID"))) return slot;
    }
    return null;
  }

  @Override
  protected void onStart() {
    super.onStart();
    visible = true;
    makePlayer();
    key = "";
    handler.post(loop);
  }

  @Override
  protected void onStop() {
    visible = false;
    finishEvent("interrupted");
    handler.removeCallbacksAndMessages(null);
    if (player != null) {
      surface.setPlayer(null);
      player.release();
      player = null;
    }
    super.onStop();
  }

  @Override
  protected void onDestroy() {
    if (link != null) link.close();
    super.onDestroy();
  }

  final class Pattern extends View {
    int mode;
    Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

    Pattern() {
      super(PlayerActivity.this);
    }

    protected void onDraw(Canvas canvas) {
      canvas.drawColor(Color.BLACK);
      JSONObject m = link == null ? null : link.active,
          c = m == null ? null : m.optJSONObject("Config");
      int width = c == null ? 1920 : c.optInt("Width", 1920),
          height = c == null ? 1080 : c.optInt("Height", 1080);
      float scale = Math.min((float) getWidth() / width, (float) getHeight() / height);
      canvas.translate((getWidth() - width * scale) / 2, (getHeight() - height * scale) / 2);
      canvas.scale(scale, scale);
      int x = c == null ? 0 : c.optInt("X"),
          y = c == null ? 0 : c.optInt("Y"),
          w = c == null ? width : c.optInt("W", width),
          h = c == null ? height : c.optInt("H", height);
      canvas.translate(x, y);
      canvas.clipRect(0, 0, w, h);
      if (mode < 3) {
        canvas.drawColor(new int[] {Color.RED, Color.GREEN, Color.BLUE}[mode]);
        return;
      }
      p.setColor(Color.WHITE);
      p.setStyle(Paint.Style.STROKE);
      p.setStrokeWidth(2);
      int step = Math.max(10, Math.min(w, h) / 8);
      for (int i = 0; i <= w; i += step) canvas.drawLine(i, 0, i, h, p);
      for (int i = 0; i <= h; i += step) canvas.drawLine(0, i, w, i, p);
      canvas.drawCircle(w / 2f, h / 2f, Math.min(w, h) * .38f, p);
      p.setStyle(Paint.Style.FILL);
      p.setTextSize(Math.max(14, step * .65f));
      int t = (int) p.getTextSize();
      canvas.drawText("1", 4, t, p);
      canvas.drawText("2", w - t, t, p);
      canvas.drawText("3", w - t, h - 4, p);
      canvas.drawText("4", 4, h - 4, p);
    }
  }
}

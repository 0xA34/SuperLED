package vn.toantrung.led;

import android.content.*;
import android.database.Cursor;
import android.database.sqlite.*;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import org.json.*;

final class LocalStore extends SQLiteOpenHelper {
  final File cache;

  LocalStore(Context context) {
    super(context, "led-control.db", null, 1);
    cache = new File(context.getFilesDir(), "media");
    cache.mkdirs();
  }

  public void onCreate(SQLiteDatabase d) {
    d.execSQL("CREATE TABLE state(k TEXT PRIMARY KEY,v TEXT NOT NULL)");
    d.execSQL("CREATE TABLE play(id TEXT PRIMARY KEY,body TEXT NOT NULL,open INTEGER DEFAULT 0)");
  }

  public void onUpgrade(SQLiteDatabase db, int oldVersion, int newVersion) {}

  synchronized JSONObject get(String key) {
    try (Cursor c =
        getReadableDatabase().rawQuery("SELECT v FROM state WHERE k=?", new String[] {key})) {
      return c.moveToFirst() ? new JSONObject(c.getString(0)) : null;
    } catch (JSONException e) {
      return null;
    }
  }

  synchronized void put(String key, JSONObject value) {
    if (value == null) {
      getWritableDatabase().delete("state", "k=?", new String[] {key});
      return;
    }
    ContentValues v = new ContentValues();
    v.put("k", key);
    v.put("v", value.toString());
    getWritableDatabase().insertWithOnConflict("state", null, v, SQLiteDatabase.CONFLICT_REPLACE);
  }

  File file(JSONObject m) {
    return new File(
        cache, m.optString("SHA") + ("image".equals(m.optString("Kind")) ? ".png" : ".mp4"));
  }

  static String hex(byte[] data) {
    StringBuilder s = new StringBuilder();
    for (byte b : data) s.append(String.format(Locale.ROOT, "%02x", b & 255));
    return s.toString();
  }

  static boolean verified(File file, JSONObject f) throws Exception {
    if (!file.isFile() || file.length() != f.getLong("Bytes")) return false;
    MessageDigest d = MessageDigest.getInstance("SHA-256");
    try (InputStream in = new FileInputStream(file)) {
      byte[] buf = new byte[65536];
      int n;
      while ((n = in.read(buf)) != -1) d.update(buf, 0, n);
    }
    return hex(d.digest()).equals(f.getString("SHA"));
  }

  static void accept(File tmp, File out, JSONObject file, long bytes, byte[] digest)
      throws Exception {
    if (bytes != file.getLong("Bytes") || !hex(digest).equals(file.getString("SHA")))
      throw new IOException("Sai SHA-256: " + file.optString("Name"));
    Files.move(
        tmp.toPath(),
        out.toPath(),
        StandardCopyOption.ATOMIC_MOVE,
        StandardCopyOption.REPLACE_EXISTING);
  }

  synchronized void activate(JSONObject m) throws Exception {
    SQLiteDatabase db = getWritableDatabase();
    db.beginTransaction();
    try {
      JSONObject old = get("active");
      if (old != null && old.optLong("Version") >= m.optLong("Version")) return;
      JSONObject fs = m.getJSONObject("Files");
      Iterator<String> it = fs.keys();
      while (it.hasNext()) {
        JSONObject f = fs.getJSONObject(it.next());
        if (!file(f).isFile() || file(f).length() != f.getLong("Bytes"))
          throw new IOException("Thiếu file đã xác minh");
      }
      put("active", m);
      db.setTransactionSuccessful();
    } finally {
      db.endTransaction();
    }
  }

  void clean(JSONObject... manifests) {
    Set<String> keep = new HashSet<>();
    for (JSONObject obj : manifests) {
      if (obj == null) continue;
      JSONObject fs = obj.optJSONObject("Files");
      if (fs != null) {
        Iterator<String> ks = fs.keys();
        while (ks.hasNext()) keep.add(file(fs.optJSONObject(ks.next())).getName());
      }
      JSONObject f = obj.optJSONObject("file");
      if (f != null) keep.add(file(f).getName());
    }
    File[] all = cache.listFiles();
    if (all != null) for (File f : all) if (!keep.contains(f.getName())) f.delete();
  }

  synchronized void event(JSONObject body, boolean open) {
    ContentValues v = new ContentValues();
    v.put("id", body.optString("ID"));
    v.put("body", body.toString());
    v.put("open", open ? 1 : 0);
    getWritableDatabase().insertWithOnConflict("play", null, v, SQLiteDatabase.CONFLICT_REPLACE);
  }

  synchronized void recover() {
    getWritableDatabase().execSQL("UPDATE play SET open=0 WHERE open=1");
  }

  synchronized JSONArray pending() throws JSONException {
    JSONArray out = new JSONArray();
    try (Cursor c =
        getReadableDatabase()
            .rawQuery("SELECT body FROM play WHERE open=0 ORDER BY rowid LIMIT 100", null)) {
      while (c.moveToNext()) out.put(new JSONObject(c.getString(0)));
    }
    return out;
  }

  synchronized void confirm(JSONArray arr) {
    SQLiteDatabase d = getWritableDatabase();
    d.beginTransaction();
    try {
      for (int i = 0; i < arr.length(); i++)
        d.delete("play", "id=? AND open=0", new String[] {arr.optJSONObject(i).optString("ID")});
      d.setTransactionSuccessful();
    } finally {
      d.endTransaction();
    }
  }

  synchronized void clear() {
    getWritableDatabase().delete("state", null, null);
    getWritableDatabase().delete("play", null, null);
    clean();
  }
}

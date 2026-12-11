package vn.toantrung.led;

import android.content.*;
import android.os.*;
import android.provider.Settings;
import android.util.DisplayMetrics;
import java.io.*;
import java.net.*;
import java.nio.file.*;
import java.security.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.concurrent.atomic.*;
import okhttp3.*;
import org.json.*;

final class Link {
  interface Listener {
    void changed();

    void pairing(String text);
  }

  final Context ctx;
  final LocalStore store;
  final Listener listener;
  final SharedPreferences prefs;
  final OkHttpClient http =
      new OkHttpClient.Builder()
          .connectTimeout(8, TimeUnit.SECONDS)
          .readTimeout(40, TimeUnit.SECONDS)
          .build();
  final ScheduledExecutorService control = Executors.newSingleThreadScheduledExecutor(),
      downloads = Executors.newSingleThreadScheduledExecutor();
  final AtomicBoolean syncing = new AtomicBoolean(), again = new AtomicBoolean();
  volatile boolean closed;
  volatile WebSocket socket;
  volatile String state = "waiting", error = "", playing = "";
  volatile long received;
  volatile JSONObject active, notice;
  final String base;
  volatile String token, box;
  volatile long nextSocket, nextSync;
  volatile int wsFailures;
  int failures;

  Link(Context c, LocalStore s, String url, Listener l) {
    ctx = c;
    store = s;
    listener = l;
    base = url;
    active = s.get("active");
    notice = s.get("notice");
    prefs = c.getSharedPreferences("led", 0);
    token = prefs.getString("token", "");
    box = prefs.getString("box", "");
  }

  static JSONObject obj(Object... vals) {
    JSONObject j = new JSONObject();
    try {
      for (int i = 0; i < vals.length; i += 2) j.put((String) vals[i], vals[i + 1]);
    } catch (JSONException e) {
      throw new IllegalArgumentException(e);
    }
    return j;
  }

  long now() {
    long trusted = prefs.getLong("server", 0),
        at = prefs.getLong("at", 0),
        wall = System.currentTimeMillis();
    int boot = Settings.Global.getInt(ctx.getContentResolver(), "boot_count", -1);
    if (trusted == 0) return 0;
    if (boot >= 0 && boot == prefs.getInt("boot", -2) && SystemClock.elapsedRealtime() >= at)
      return trusted + SystemClock.elapsedRealtime() - at;
    long old = prefs.getLong("wall", 0);
    return wall >= old - 60000 && Math.abs(trusted - old) < 300000 ? wall : 0;
  }

  void clock(long ts) {
    prefs
        .edit()
        .putLong("server", ts)
        .putLong("at", SystemClock.elapsedRealtime())
        .putLong("wall", System.currentTimeMillis())
        .putInt("boot", Settings.Global.getInt(ctx.getContentResolver(), "boot_count", -1))
        .apply();
  }

  JSONObject meta() {
    String ip = "";
    try {
      for (NetworkInterface n : Collections.list(NetworkInterface.getNetworkInterfaces()))
        for (InetAddress a : Collections.list(n.getInetAddresses()))
          if (a instanceof Inet4Address && !a.isLoopbackAddress()) ip = a.getHostAddress();
    } catch (Exception ignored) {
    }
    DisplayMetrics d = ctx.getResources().getDisplayMetrics();
    return obj(
        "Name",
        Build.MANUFACTURER + " " + Build.MODEL,
        "SDK",
        String.valueOf(Build.VERSION.SDK_INT),
        "IP",
        ip,
        "Size",
        d.widthPixels + "×" + d.heightPixels,
        "Hardware",
        Settings.Secure.getString(ctx.getContentResolver(), Settings.Secure.ANDROID_ID));
  }

  Request.Builder request(String path) {
    return new Request.Builder().url(base + path).header("Authorization", "Bearer " + token);
  }

  JSONObject call(String path, Object body) throws Exception {
    Request.Builder b = request(path);
    if (body != null)
      b.post(RequestBody.create(body.toString(), MediaType.get("application/json")));
    try (Response r = http.newCall(b.build()).execute()) {
      if (r.code() == 401 && path.startsWith("/api/box/")) {
        revoked();
        throw new IOException("Đã thu hồi");
      }
      if (!r.isSuccessful()) throw new IOException("HTTP " + r.code());
      String t = r.body().string();
      return t.isEmpty() ? new JSONObject() : new JSONObject(t);
    }
  }

  void start() {
    control.scheduleWithFixedDelay(this::tick, 0, 15, TimeUnit.SECONDS);
  }

  synchronized void ws() {
    if (socket != null || closed || System.currentTimeMillis() < nextSocket) return;
    boolean pair = token.isEmpty();
    Request req = request(pair ? "/api/pair/ws" : "/api/box/ws").build();
    socket =
        http.newWebSocket(
            req,
            new WebSocketListener() {
              @Override
              public void onOpen(WebSocket s, Response r) {
                wsFailures = 0;
                if (pair) s.send(meta().toString());
              }

              @Override
              public void onMessage(WebSocket s, String text) {
                if (closed) return;
                try {
                  JSONObject j = new JSONObject(text);
                  if (!pair) {
                    sync();
                    return;
                  }
                  if (j.has("Code"))
                    listener.pairing(
                        j.getString("Code")
                            + "\n"
                            + meta().optString("Name")
                            + "  ·  "
                            + meta().optString("IP")
                            + "  ·  SDK "
                            + Build.VERSION.SDK_INT);
                  if (j.has("token")) {
                    synchronized (Link.this) {
                      if (closed) return;
                      token = j.getString("token");
                      box = j.getString("id");
                      prefs.edit().putString("token", token).putString("box", box).commit();
                    }
                    listener.changed();
                    s.close(1000, "paired");
                    control.execute(Link.this::tick);
                  }
                } catch (Exception ignored) {
                }
              }

              @Override
              public void onClosed(WebSocket s, int c, String why) {
                drop(s);
              }

              @Override
              public void onClosing(WebSocket s, int c, String why) {
                s.close(c, why);
                drop(s);
              }

              @Override
              public void onFailure(WebSocket s, Throwable t, Response r) {
                if (!closed && r != null && r.code() == 401 && !pair) revoked();
                drop(s);
              }
            });
  }

  synchronized void drop(WebSocket s) {
    if (socket == s) {
      socket = null;
      wsFailures = Math.min(5, wsFailures + 1);
      nextSocket = System.currentTimeMillis() + (1L << wsFailures) * 2000;
    }
  }

  synchronized void revoked() {
    if (token.isEmpty()) return;
    token = "";
    box = "";
    prefs.edit().remove("token").remove("box").commit();
    active = null;
    notice = null;
    store.clear();
    if (socket != null) socket.cancel();
    socket = null;
    listener.changed();
  }

  void tick() {
    if (closed) return;
    try {
      ws();
      if (token.isEmpty()) return;
      JSONObject res =
          call(
              "/api/box/beat",
              obj(
                  "Active",
                  active == null ? 0 : active.optLong("Version"),
                  "Received",
                  received,
                  "Playing",
                  playing,
                  "State",
                  state,
                  "Error",
                  error,
                  "Free",
                  store.cache.getUsableSpace()));
      clock(res.getLong("now"));
      JSONArray events = store.pending();
      if (events.length() > 0) {
        call("/api/box/events", events);
        store.confirm(events);
      }
      JSONObject ack = store.get("ack");
      if (ack != null) {
        call("/api/box/notice", ack);
        synchronized (store) {
          JSONObject latest = store.get("ack");
          if (latest != null && latest.toString().equals(ack.toString())) store.put("ack", null);
        }
      }
      if (System.currentTimeMillis() >= nextSync) sync();
    } catch (Exception e) {
      if (!closed) error = e.getMessage();
    }
  }

  void ack(String n, String s) {
    if (!n.isEmpty()) store.put("ack", obj("ID", n, "State", s));
  }

  void sync() {
    if (closed || token.isEmpty()) return;
    if (!syncing.compareAndSet(false, true)) {
      again.set(true);
      return;
    }
    downloads.execute(
        () -> {
          try {
            doSync();
            failures = 0;
            nextSync = System.currentTimeMillis() + 15000;
          } catch (Exception e) {
            state = "error";
            error = e.getMessage();
            failures = Math.min(5, failures + 1);
            nextSync = System.currentTimeMillis() + (1L << failures) * 1000;
          } finally {
            syncing.set(false);
            if (again.getAndSet(false) && !closed) sync();
          }
        });
  }

  void doSync() throws Exception {
    String original = token;
    JSONObject m = call("/api/box/manifest", null),
        n = call("/api/box/notice", null),
        cfg = m.getJSONObject("Config");
    received = m.getLong("Version");
    if (!n.has("id") && notice != null) {
      ack(notice.optString("id"), "ended");
      notice = null;
      store.put("notice", null);
      listener.changed();
    }
    store.clean(active, m, notice, n);
    if (n.has("id") && (notice == null || !n.optString("id").equals(notice.optString("id")))) {
      ack(n.optString("id"), "received");
      if (!fetch(n.getJSONObject("file"), cfg)) return;
      synchronized (this) {
        if (closed || !original.equals(token)) return;
        notice = n;
        store.put("notice", n);
      }
      listener.changed();
    }
    if (active == null || received > active.optLong("Version")) {
      JSONObject fs = m.getJSONObject("Files");
      Iterator<String> keys = fs.keys();
      while (keys.hasNext()) if (!fetch(fs.getJSONObject(keys.next()), cfg)) return;
      synchronized (this) {
        if (closed || !original.equals(token)) return;
        store.activate(m);
        active = store.get("active");
      }
      listener.changed();
    }
    state = "ready";
    error = "";
  }

  boolean fetch(JSONObject f, JSONObject cfg) throws Exception {
    File out = store.file(f);
    if (LocalStore.verified(out, f)) return true;
    if (!Rules.window(cfg, now())) {
      state = "window";
      return false;
    }
    if (store.cache.getUsableSpace() < f.getLong("Bytes") + 4L * 1024 * 1024)
      throw new IOException("Thiếu dung lượng");
    state = "downloading";
    File tmp = new File(store.cache, f.getString("SHA") + ".part");
    MessageDigest digest = MessageDigest.getInstance("SHA-256");
    long total = 0;
    try (Response r =
        http.newCall(request("/api/box/file/" + f.getString("ID")).build()).execute()) {
      if (!r.isSuccessful()) throw new IOException("Tải media HTTP " + r.code());
      try (InputStream in = r.body().byteStream();
          FileOutputStream target = new FileOutputStream(tmp)) {
        byte[] buf = new byte[32768];
        int n;
        while ((n = in.read(buf)) != -1) {
          if (closed || token.isEmpty()) throw new IOException("Đã dừng");
          if (!Rules.window(cfg, now())) {
            state = "window";
            return false;
          }
          target.write(buf, 0, n);
          digest.update(buf, 0, n);
          total += n;
          if (total > f.getLong("Bytes")) throw new IOException("Sai kích thước");
        }
        target.getFD().sync();
      }
      LocalStore.accept(tmp, out, f, total, digest.digest());
      return true;
    } finally {
      tmp.delete();
    }
  }

  void close() {
    closed = true;
    if (socket != null) socket.cancel();
    control.shutdownNow();
    downloads.shutdownNow();
    http.dispatcher().cancelAll();
  }
}

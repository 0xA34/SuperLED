package vn.toantrung.led;

import android.app.*;
import android.graphics.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import androidx.media3.common.*;
import androidx.media3.exoplayer.*;
import androidx.media3.ui.*;
import java.util.*;
import org.json.*;

public class PlayerActivity extends Activity implements Link.Listener {
  private final Handler handler = new Handler(Looper.getMainLooper());
  private FrameLayout root;
  private PlayerView surface;
  private TextView message;
  private Pattern pattern;
  private LocalStore store;
  private Link link;
  private ExoPlayer player;
  private Rules.Selection selected = new Rules.Selection();
  private String pairMessage = "Đang xin mã ghép…", key = "";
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

  @Override
  public void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    getWindow().getDecorView().setSystemUiVisibility(5894);
    root = new FrameLayout(this);
    surface = new PlayerView(this);
    surface.setUseController(false);
    surface.setKeepContentOnPlayerReset(true);
    surface.setResizeMode(AspectRatioFrameLayout.RESIZE_MODE_FIT);
    root.addView(surface);
    message = new TextView(this);
    message.setGravity(Gravity.CENTER);
    message.setTextSize(27);
    message.setTextColor(-1);
    message.setBackgroundColor(0xff132238);
    root.addView(message);
    pattern = new Pattern();
    pattern.setVisibility(View.GONE);
    root.addView(pattern);
    root.setOnLongClickListener(
        v -> {
          tools();
          return true;
        });
    message.setOnLongClickListener(
        v -> {
          tools();
          return true;
        });
    surface.setOnLongClickListener(
        v -> {
          tools();
          return true;
        });
    pattern.setOnClickListener(v -> stopTest());
    setContentView(root);
    store = new LocalStore(this);
    store.recover();
    String url = getSharedPreferences("led", 0).getString("url", "");
    if (url.isEmpty()) {
      message.setText("LED Control Player");
      setup();
    } else connect(url);
  }

  private void setup() {
    EditText input = new EditText(this);
    input.setSingleLine();
    input.setHint("https://led.congty.vn");
    input.setText(getSharedPreferences("led", 0).getString("url", ""));
    AlertDialog dialog =
        new AlertDialog.Builder(this)
            .setTitle("Địa chỉ máy chủ LED")
            .setView(input)
            .setNegativeButton("Đóng", null)
            .setPositiveButton("Kết nối", null)
            .create();
    dialog.setOnShowListener(
        d ->
            dialog
                .getButton(-1)
                .setOnClickListener(
                    v -> {
                      String url = input.getText().toString().trim().replaceAll("/+$", "");
                      try {
                        java.net.URI uri = new java.net.URI(url);
                        if (uri.getHost() == null
                            || uri.getUserInfo() != null
                            || uri.getQuery() != null
                            || uri.getFragment() != null
                            || !("https".equals(uri.getScheme())
                                || "http".equals(uri.getScheme())
                                    && getPackageName().endsWith(".pilot"))) throw new Exception();
                      } catch (Exception e) {
                        input.setError("Nhập URL HTTPS. Bản pilot cũng chấp nhận HTTP nội bộ.");
                        return;
                      }
                      String old = getSharedPreferences("led", 0).getString("url", "");
                      if (!url.equals(old) && !old.isEmpty()) {
                        new AlertDialog.Builder(this)
                            .setMessage(
                                "Đổi máy chủ sẽ xóa lịch và ghép nối đang lưu trên Box này.")
                            .setNegativeButton("Giữ lại", null)
                            .setPositiveButton(
                                "Đổi máy chủ",
                                (a, b) -> {
                                  if (link != null) link.close();
                                  store.clear();
                                  getSharedPreferences("led", 0).edit().clear().commit();
                                  dialog.dismiss();
                                  connect(url);
                                })
                            .show();
                      } else {
                        dialog.dismiss();
                        connect(url);
                      }
                    }));
    dialog.show();
  }

  private void connect(String url) {
    if (link != null) link.close();
    getSharedPreferences("led", 0).edit().putString("url", url).commit();
    link = new Link(this, store, url, this);
    key = "";
    link.start();
    changed();
  }

  public void changed() {
    runOnUiThread(
        () -> {
          if (visible) evaluate();
        });
  }

  public void pairing(String text) {
    pairMessage = text;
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
              "Địa chỉ máy chủ",
              "Tiếp tục phát"
            },
            (d, i) -> {
              if (i < 4) {
                finishEvent("interrupted");
                if (player != null) player.pause();
                testUntil = SystemClock.elapsedRealtime() + 60000;
                pattern.mode = i;
                pattern.setVisibility(View.VISIBLE);
                pattern.invalidate();
              } else if (i == 4) setup();
              else stopTest();
            })
        .show();
  }

  @Override
  public boolean onKeyUp(int code, KeyEvent e) {
    if (testUntil > 0) {
      stopTest();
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
    else tools();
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

  private void evaluate() {
    if (!visible || link == null || player == null) return;
    if (testUntil > 0) {
      if (SystemClock.elapsedRealtime() >= testUntil) stopTest();
      return;
    }
    track();
    boolean paired = !link.token.isEmpty();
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
    if (selected.entries.isEmpty()) {
      message.setText(paired ? "LED Control\nĐang chờ nội dung" : pairMessage);
      message.setVisibility(View.VISIBLE);
    } else {
      message.setVisibility(View.GONE);
      if (player.isPlaying()) begin();
    }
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

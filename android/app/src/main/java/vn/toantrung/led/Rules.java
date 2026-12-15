package vn.toantrung.led;

import java.time.*;
import org.json.*;

/**
 * Only the download window, for Link.java: the app itself uses scheduler/Scheduler.kt and
 * sync/DownloadWindow.kt. Delete together with Link.java.
 */
final class Rules {
  static int minute(String s) {
    return LocalTime.parse(s).toSecondOfDay() / 60;
  }

  static boolean window(JSONObject config, long now) {
    String start = config.optString("From"), end = config.optString("To");
    if (start.isEmpty() || end.isEmpty()) return true;
    int a = minute(start),
        b = minute(end),
        n =
            Instant.ofEpochMilli(now)
                    .atZone(ZoneId.of(config.optString("Zone", "Asia/Ho_Chi_Minh")))
                    .toLocalTime()
                    .toSecondOfDay()
                / 60;
    return a < b ? n >= a && n < b : n >= a || n < b;
  }
}

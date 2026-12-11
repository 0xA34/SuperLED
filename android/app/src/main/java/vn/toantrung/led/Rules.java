package vn.toantrung.led;

import java.time.*;
import java.util.*;
import org.json.*;

final class Rules {
  static boolean valid(JSONObject f, long now) {
    return f != null
        && now >= f.optLong("ValidFrom")
        && (f.optLong("ValidUntil") == 0 || now < f.optLong("ValidUntil"));
  }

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

  static JSONObject winner(JSONObject plan, String box, ZonedDateTime t) {
    JSONArray arr = plan.optJSONArray("Slots");
    JSONObject best = null;
    if (arr == null) return null;
    for (int i = 0; i < arr.length(); i++) {
      JSONObject s = arr.optJSONObject(i);
      String target = s.optString("Box");
      if (!target.isEmpty() && !target.equals(box)) continue;
      int a = minute(s.optString("Start")),
          b = minute(s.optString("End")),
          n = t.getHour() * 60 + t.getMinute();
      LocalDate day = t.toLocalDate();
      if (a < b) {
        if (n < a || n >= b) continue;
      } else if (n < b) {
        day = day.minusDays(1);
      } else if (n < a) {
        continue;
      }
      String first = s.optString("First"), last = s.optString("Last"), d = day.toString();
      if (!first.isEmpty() && d.compareTo(first) < 0 || !last.isEmpty() && d.compareTo(last) > 0)
        continue;
      JSONArray days = s.optJSONArray("Days");
      boolean ok = false;
      for (int j = 0; days != null && j < days.length(); j++)
        if (days.optInt(j) == day.getDayOfWeek().getValue()) ok = true;
      if (ok
          && (best == null
              || s.optInt("Priority") > best.optInt("Priority")
              || s.optInt("Priority") == best.optInt("Priority") && !target.isEmpty())) best = s;
    }
    return best;
  }

  static final class Entry {
    final JSONObject file;
    final int seconds;

    Entry(JSONObject f, int s) {
      file = f;
      seconds = s;
    }

    String id() {
      return file.optString("ID");
    }
  }

  static final class Selection {
    String key = "", notice = "";
    long version;
    List<Entry> entries = new ArrayList<>();
  }

  static Selection choose(JSONObject m, JSONObject notice, String box, long now) {
    Selection out = new Selection();
    if (now == 0) return out;
    if (notice != null
        && notice.optLong("until") > now
        && valid(notice.optJSONObject("file"), now)) {
      out.notice = notice.optString("id");
      out.key = "n" + out.notice;
      out.entries.add(new Entry(notice.optJSONObject("file"), 10));
      out.version = m == null ? 0 : m.optLong("Version");
      return out;
    }
    if (m == null) return out;
    JSONObject p = m.optJSONObject("Plan"), fs = m.optJSONObject("Files");
    if (p == null || fs == null) return out;
    out.version = m.optLong("Version");
    JSONObject slot =
        winner(
            p,
            box,
            Instant.ofEpochMilli(now)
                .atZone(
                    ZoneId.of(m.optJSONObject("Config").optString("Zone", "Asia/Ho_Chi_Minh"))));
    String key = "default";
    if (slot != null) {
      key = slot.optString("ID");
      JSONArray lists = p.optJSONArray("Lists");
      for (int i = 0; lists != null && i < lists.length(); i++) {
        JSONObject l = lists.optJSONObject(i);
        if (!l.optString("ID").equals(slot.optString("List"))) continue;
        JSONArray items = l.optJSONArray("Items");
        for (int j = 0; items != null && j < items.length(); j++) {
          JSONObject item = items.optJSONObject(j), f = fs.optJSONObject(item.optString("Media"));
          if (valid(f, now)) out.entries.add(new Entry(f, item.optInt("Seconds", 10)));
        }
      }
    }
    if (out.entries.isEmpty()) {
      JSONObject f = fs.optJSONObject(p.optString("Fallback"));
      if (valid(f, now)) out.entries.add(new Entry(f, 10));
    }
    StringBuilder b = new StringBuilder().append(out.version).append('/').append(key);
    for (Entry e : out.entries) b.append('/').append(e.id());
    out.key = b.toString();
    return out;
  }
}

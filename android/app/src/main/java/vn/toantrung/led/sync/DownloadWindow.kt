package vn.toantrung.led.sync

import java.time.DateTimeException
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import vn.toantrung.led.protocol.Config

/** The unit's download window (NT-13), `Rules.window` of the pilot. */
object DownloadWindow {
    /**
     * True when the Box may download at [nowMs]. No window configured (or an unreadable one) means
     * always open. A window that crosses midnight, e.g. 22:00–05:00, is open on both sides of it.
     * With a window but no trusted time the Box cannot tell, so it waits.
     */
    fun isOpen(config: Config, nowMs: Long?): Boolean {
        if (config.from.isEmpty() || config.to.isEmpty()) return true
        val from = minuteOf(config.from) ?: return true
        val to = minuteOf(config.to) ?: return true
        if (nowMs == null) return false
        val zone = runCatching { ZoneId.of(config.zone) }.getOrElse { ZoneId.of(DEFAULT_ZONE) }
        val now = Instant.ofEpochMilli(nowMs).atZone(zone).toLocalTime().toSecondOfDay() / 60
        return if (from < to) now in from until to else now >= from || now < to
    }

    private fun minuteOf(hhmm: String): Int? =
        try {
            LocalTime.parse(hhmm).toSecondOfDay() / 60
        } catch (e: DateTimeException) {
            null
        }

    private const val DEFAULT_ZONE = "Asia/Ho_Chi_Minh"
}

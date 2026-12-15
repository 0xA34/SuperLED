package vn.toantrung.led.ui

import java.util.Locale
import vn.toantrung.led.protocol.SyncStatus

enum class Screen {
    PAIRING,
    IDLE,
    PLAYING,
}

/** Why a paired Box is showing the idle screen instead of content. */
enum class IdleReason {
    /** No trusted server time yet, so the schedule cannot be evaluated. */
    NO_CLOCK,
    /** Nothing activated yet and no sync result so far. */
    LOADING,
    DOWNLOADING,
    /** Outside the unit's download window. */
    WINDOW,
    ERROR,
    /** Nothing published for this Box yet (the server hands out version 0). */
    NO_SCHEDULE,
    /** The latest published version has no slot for this Box and no fallback. */
    EMPTY_SCHEDULE,
    /** Content is due, but none of it can be played on this Box. */
    UNPLAYABLE,
    /** A schedule exists but no slot is active now and there is no fallback. */
    NOTHING_NOW,
}

enum class AgoUnit {
    NOW,
    SECONDS,
    MINUTES,
    HOURS,
    DAYS,
}

/** Display decisions, free of Android so they run under plain JUnit. */
object ScreenRules {
    /** Lifetime of a pairing code, fixed in server/devices.go (newPair). */
    const val PAIR_CODE_LIFETIME_MS = 5 * 60_000L

    /** The Box beats every 15 s; the server marks it Offline after about 33 s. */
    const val ONLINE_WITHIN_MS = 40_000L

    fun screen(s: BoxStatus): Screen =
        when {
            !s.paired -> Screen.PAIRING
            s.playingCount > 0 -> Screen.PLAYING
            else -> Screen.IDLE
        }

    fun idleReason(s: BoxStatus): IdleReason {
        if (s.trustedNowMs == null) return IdleReason.NO_CLOCK
        val active = s.activeVersion
        // A newer version is on its way (or nothing is active): say what the download is doing.
        if (active == null || s.receivedVersion > active) {
            when (s.sync) {
                SyncStatus.DOWNLOADING -> return IdleReason.DOWNLOADING
                SyncStatus.WINDOW -> return IdleReason.WINDOW
                SyncStatus.ERROR -> return IdleReason.ERROR
                else -> if (active == null) return IdleReason.LOADING
            }
        }
        return when {
            active == 0L -> IdleReason.NO_SCHEDULE
            s.planEmpty -> IdleReason.EMPTY_SCHEDULE
            s.playProblem.isNotEmpty() -> IdleReason.UNPLAYABLE
            else -> IdleReason.NOTHING_NOW
        }
    }

    fun isCode(code: String): Boolean = code.length == 6 && code.all { it in '0'..'9' }

    fun codeRemainingMs(s: BoxStatus): Long = (PAIR_CODE_LIFETIME_MS - s.pairingCodeAgeMs).coerceAtLeast(0)

    /** A code is worth showing only while the server can still accept it. */
    fun showCode(s: BoxStatus): Boolean = isCode(s.pairingCode) && s.pairingProblem.isEmpty() && codeRemainingMs(s) > 0

    /** "123456" -> "123 456", easier to read from across a room. */
    fun groupCode(code: String): String = if (isCode(code)) code.substring(0, 3) + " " + code.substring(3) else code

    fun online(s: BoxStatus): Boolean = s.lastContactAgoMs.let { it != null && it < ONLINE_WITHIN_MS }

    /** 272_000 -> "4:32". Rounds up so a fresh 5-minute code starts at "5:00". */
    fun minutesSeconds(ms: Long): String {
        val total = (ms.coerceAtLeast(0) + 999) / 1000
        return String.format(Locale.ROOT, "%d:%02d", total / 60, total % 60)
    }

    fun ago(ms: Long): Pair<AgoUnit, Long> =
        when {
            ms < 5_000 -> AgoUnit.NOW to 0L
            ms < 60_000 -> AgoUnit.SECONDS to ms / 1_000
            ms < 3_600_000 -> AgoUnit.MINUTES to ms / 60_000
            ms < 86_400_000 -> AgoUnit.HOURS to ms / 3_600_000
            else -> AgoUnit.DAYS to ms / 86_400_000
        }

    /** 1_288_490_189 -> "1,2 GB", with the Vietnamese decimal comma. */
    fun bytes(n: Long): String {
        if (n < 0) return "?"
        val units = arrayOf("B", "KB", "MB", "GB", "TB")
        var value = n.toDouble()
        var unit = 0
        while (value >= 1024 && unit < units.lastIndex) {
            value /= 1024
            unit++
        }
        val digits = if (unit == 0 || value >= 100) "%.0f" else "%.1f"
        return String.format(Locale.ROOT, digits, value).replace('.', ',') + " " + units[unit]
    }

    /** Wide screens (TV, LED, phone in landscape) put the pairing code and the device card side by side. */
    fun sideBySide(width: Int, height: Int): Boolean = width > height

    /** Short screens (phone in landscape) drop the big logo so the idle screen fits without scrolling. */
    fun compact(heightDp: Float): Boolean = heightDp < 520f
}

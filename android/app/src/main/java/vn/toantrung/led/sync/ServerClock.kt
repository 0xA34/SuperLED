package vn.toantrung.led.sync

import android.content.Context
import android.content.SharedPreferences
import android.os.SystemClock
import android.provider.Settings
import kotlin.math.abs
import vn.toantrung.led.protocol.TrustedClock

/**
 * Server time carried forward with the monotonic clock, so a wrong device clock cannot change
 * what plays. Same rules and the same `led` preference keys as the pilot (`Link.now()`), so a Box
 * updated from the pilot keeps its time.
 *
 * - Same boot as the last heartbeat: server time + time elapsed since then.
 * - After a reboot the monotonic clock restarts, so the device clock is trusted only if it agreed
 *   with the server at the last heartbeat and has not gone backwards since.
 * - Otherwise null until the next heartbeat (the player shows the idle screen).
 */
class ServerClock(
    private val prefs: SharedPreferences,
    private val bootCount: () -> Int,
    private val elapsed: () -> Long = SystemClock::elapsedRealtime,
    private val wall: () -> Long = System::currentTimeMillis,
) : TrustedClock {

    override fun nowMs(): Long? {
        val server = prefs.getLong(SERVER, 0)
        if (server == 0L) return null
        val at = prefs.getLong(AT, 0)
        val now = elapsed()
        val boot = bootCount()
        if (boot >= 0 && boot == prefs.getInt(BOOT, -2) && now >= at) return server + now - at
        val lastWall = prefs.getLong(WALL, 0)
        val w = wall()
        return if (w >= lastWall - MAX_BACK_MS && abs(server - lastWall) < MAX_SKEW_MS) w else null
    }

    /** Records [serverMs] from a heartbeat reply. */
    fun sync(serverMs: Long) {
        prefs.edit()
            .putLong(SERVER, serverMs)
            .putLong(AT, elapsed())
            .putLong(WALL, wall())
            .putInt(BOOT, bootCount())
            .apply()
    }

    companion object {
        private const val SERVER = "server"
        private const val AT = "at"
        private const val WALL = "wall"
        private const val BOOT = "boot"

        /** The device clock may go back this much after a reboot and still be trusted. */
        private const val MAX_BACK_MS = 60_000L

        /** The device clock must have been this close to the server at the last heartbeat. */
        private const val MAX_SKEW_MS = 300_000L

        fun of(context: Context): ServerClock =
            ServerClock(
                context.getSharedPreferences("led", Context.MODE_PRIVATE),
                bootCount = { Settings.Global.getInt(context.contentResolver, Settings.Global.BOOT_COUNT, -1) },
            )
    }
}

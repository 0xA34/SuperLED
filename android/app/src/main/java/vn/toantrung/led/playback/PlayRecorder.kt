package vn.toantrung.led.playback

import java.util.UUID
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.PlayLog
import vn.toantrung.led.protocol.TrustedClock
import vn.toantrung.led.scheduler.Clip

/**
 * Proof of play (NT-09): one [PlayEvent] per clip, opened when it starts and closed when it ends.
 * Counts only the time the player was really running, measured with the monotonic clock.
 *
 * While a clip runs, its played time is saved every [SAVE_MS] by opening the same event again
 * (same id, so it replaces the row). After a power cut the event is sent as `unknown` with the
 * last saved time.
 */
class PlayRecorder(
    private val log: PlayLog,
    private val clock: TrustedClock,
    private val elapsed: () -> Long,
    private val newId: () -> String = { UUID.randomUUID().toString() },
) {
    private var event: PlayEvent? = null

    /** When the current stretch of playing began, null while paused or buffering. */
    private var since: Long? = null
    private var savedAt = 0L

    val isOpen: Boolean
        get() = event != null

    /** [clip] is on screen and running. Does nothing if a play is already open. */
    fun start(clip: Clip, version: Long) {
        if (event != null) return
        val e = newEvent(clip, version) ?: return
        event = e
        since = elapsed()
        savedAt = elapsed()
        log.open(e)
    }

    /** The player started or stopped moving (buffering, pause). */
    fun running(yes: Boolean) {
        if (event == null) return
        count()
        since = if (yes) elapsed() else null
    }

    /** Call now and then while playing. */
    fun tick() {
        if (event == null || since == null || elapsed() - savedAt < SAVE_MS) return
        count()
        savedAt = elapsed()
        event?.let(log::open)
    }

    fun finish(outcome: Outcome) {
        count()
        val e = event ?: return
        event = null
        since = null
        log.close(e.id, e.played, outcome)
    }

    /** [clip] could not be played at all: logged as an error with no played time. */
    fun failed(clip: Clip, version: Long) {
        val e = newEvent(clip, version) ?: return
        log.open(e)
        log.close(e.id, 0, Outcome.ERROR)
    }

    private fun newEvent(clip: Clip, version: Long): PlayEvent? =
        clock.nowMs()?.let { PlayEvent(newId(), clip.file.id, clip.file.tag, version, it, 0, Outcome.UNKNOWN) }

    private fun count() {
        val from = since ?: return
        val now = elapsed()
        event = event?.let { it.copy(played = it.played + (now - from)) }
        since = now
    }

    companion object {
        /** The most played time a power cut can lose. Short enough for reports, long enough for flash storage. */
        const val SAVE_MS = 5_000L
    }
}

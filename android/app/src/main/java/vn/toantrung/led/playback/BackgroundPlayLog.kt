package vn.toantrung.led.playback

import android.util.Log
import java.util.concurrent.Executor
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.PlayLog

/**
 * Writes to [target] (SQLite) on [writer], so the main thread never waits for storage.
 * [writer] must run tasks one at a time, in order: a play is opened before it is closed.
 *
 * Nothing is written while [enabled] is false. A Box that was revoked or moved to another server
 * has its database wiped, and what the player still reports must not end up in the new one.
 */
class BackgroundPlayLog(private val target: PlayLog, private val writer: Executor) : PlayLog {
    @Volatile var enabled = false

    override fun open(event: PlayEvent) = write { target.open(event) }

    override fun close(id: String, playedMs: Long, outcome: Outcome) = write { target.close(id, playedMs, outcome) }

    override fun noticeState(noticeId: String, state: NoticeState) = write { target.noticeState(noticeId, state) }

    private fun write(task: () -> Unit) {
        writer.execute {
            // A full disk costs a line in the report, never the picture on the screen.
            if (enabled) runCatching(task).onFailure { Log.w("PlayLog", "Không ghi được lượt phát", it) }
        }
    }
}

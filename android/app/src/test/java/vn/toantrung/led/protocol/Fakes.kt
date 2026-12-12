package vn.toantrung.led.protocol

import java.io.File
import kotlinx.coroutines.flow.MutableStateFlow

/*
 * In-memory stand-ins for the boundary interfaces, for unit tests on either side
 * (scheduler/playback tests use these instead of the real sync/cache/storage).
 */

class FakeManifestSource(manifest: Manifest? = null, notice: Notice? = null) : ManifestSource {
    override val active = MutableStateFlow(manifest)
    override val notice = MutableStateFlow(notice)
}

/** Every entry whose id is in [ready] maps to `dir/<id>`; others are not downloaded yet. */
class FakeMediaFiles(private val dir: File, val ready: MutableSet<String> = mutableSetOf()) : MediaFiles {
    override fun fileFor(entry: FileEntry): File? = if (entry.id in ready) File(dir, entry.id) else null
}

/** Clock under test control; null = no trusted time. */
class FakeClock(var now: Long? = null) : TrustedClock {
    override fun nowMs(): Long? = now
}

class FakePlayLog : PlayLog {
    val opened = mutableListOf<PlayEvent>()
    val closed = mutableListOf<Triple<String, Long, Outcome>>()
    val notices = mutableListOf<Pair<String, NoticeState>>()

    override fun open(event: PlayEvent) {
        opened += event
    }

    override fun close(id: String, playedMs: Long, outcome: Outcome) {
        closed += Triple(id, playedMs, outcome)
    }

    override fun noticeState(noticeId: String, state: NoticeState) {
        notices += noticeId to state
    }
}

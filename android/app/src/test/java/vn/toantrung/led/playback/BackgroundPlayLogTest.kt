package vn.toantrung.led.playback

import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.SQLiteMode
import vn.toantrung.led.protocol.FakeClock
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.PlayLog
import vn.toantrung.led.scheduler.Clip
import vn.toantrung.led.storage.BoxStore

/** The recorder and the background log against the real database. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
@SQLiteMode(SQLiteMode.Mode.NATIVE)
class BackgroundPlayLogTest {
    private lateinit var store: BoxStore
    private val queue = ArrayDeque<Runnable>()
    private var elapsed = 0L
    private val clip = Clip(FileEntry(id = "m1", sha = "s", bytes = 1), 10)

    @Before
    fun setUp() {
        RuntimeEnvironment.getApplication().deleteDatabase(BoxStore.DB_NAME)
        store = BoxStore(RuntimeEnvironment.getApplication())
    }

    @After
    fun tearDown() = store.close()

    private fun drain() {
        while (queue.isNotEmpty()) queue.removeFirst().run()
    }

    @Test
    fun powerCutKeepsTheLastSavedTimeAsUnknown() {
        val log = BackgroundPlayLog(store) { it.run() }.apply { enabled = true }
        val recorder = PlayRecorder(log, FakeClock(1_000), { elapsed }, { "run1" })
        recorder.start(clip, 2)
        elapsed = 5_000
        recorder.tick()
        elapsed = 8_000 // power cut here
        assertTrue("a running play is not sent", store.pendingPlays().isEmpty())
        store.recover()
        assertEquals(listOf(PlayEvent("run1", "m1", "", 2, 1_000, 5_000, Outcome.UNKNOWN)), store.pendingPlays())
    }

    @Test
    fun savingProgressDoesNotDisturbTheClosedResult() {
        val log = BackgroundPlayLog(store) { it.run() }.apply { enabled = true }
        val recorder = PlayRecorder(log, FakeClock(1_000), { elapsed }, { "run1" })
        recorder.start(clip, 2)
        elapsed = 5_000
        recorder.tick()
        elapsed = 6_000
        recorder.finish(Outcome.COMPLETE)
        assertEquals(listOf(6_000L to Outcome.COMPLETE), store.pendingPlays().map { it.played to it.outcome })
    }

    @Test
    fun writesQueuedBeforeAWipeAreDropped() {
        val log = BackgroundPlayLog(store, queue::add).apply { enabled = true }
        log.open(PlayEvent("run1", "m1", "", 2, 1_000, 0, Outcome.UNKNOWN))
        log.noticeState("n1", NoticeState.ENDED)
        log.enabled = false
        drain()
        store.recover()
        assertTrue(store.pendingPlays().isEmpty())
        assertTrue(store.pendingAcks().isEmpty())
    }

    @Test
    fun storageErrorsDoNotReachThePlayer() {
        val broken =
            object : PlayLog {
                override fun open(event: PlayEvent) = error("disk full")

                override fun close(id: String, playedMs: Long, outcome: Outcome) = error("disk full")

                override fun noticeState(noticeId: String, state: NoticeState) = error("disk full")
            }
        BackgroundPlayLog(broken) { it.run() }.apply { enabled = true }.noticeState("n", NoticeState.PLAYING)
    }
}

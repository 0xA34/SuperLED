package vn.toantrung.led.playback

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.toantrung.led.protocol.FakeClock
import vn.toantrung.led.protocol.FakePlayLog
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.scheduler.Clip

class PlayRecorderTest {
    private val log = FakePlayLog()
    private val clock = FakeClock(1_000_000)
    private var elapsed = 50_000L
    private var ids = 0
    private val recorder = PlayRecorder(log, clock, { elapsed }, { "run${++ids}" })
    private val clip = Clip(FileEntry(id = "m1", sha = "s", bytes = 1, tag = "Tết"), 10)

    @Test
    fun completePlayIsOpenedThenClosedWithItsTime() {
        recorder.start(clip, 7)
        assertEquals(listOf(PlayEvent("run1", "m1", "Tết", 7, 1_000_000, 0, Outcome.UNKNOWN)), log.opened)
        elapsed += 3_200
        recorder.finish(Outcome.COMPLETE)
        assertEquals(listOf(Triple("run1", 3_200L, Outcome.COMPLETE)), log.closed)
        recorder.finish(Outcome.INTERRUPTED)
        assertEquals("closed once", 1, log.closed.size)
    }

    @Test
    fun startingTwiceKeepsOnePlay() {
        recorder.start(clip, 7)
        recorder.start(clip, 7)
        assertEquals(1, log.opened.size)
    }

    @Test
    fun timeWhilePausedOrBufferingIsNotCounted() {
        recorder.start(clip, 7)
        elapsed += 2_000
        recorder.running(false)
        elapsed += 9_000
        recorder.running(true)
        elapsed += 500
        recorder.finish(Outcome.INTERRUPTED)
        assertEquals(listOf(Triple("run1", 2_500L, Outcome.INTERRUPTED)), log.closed)
    }

    @Test
    fun playedTimeIsSavedEveryFiveSecondsUnderTheSameId() {
        recorder.start(clip, 7)
        elapsed += 4_999
        recorder.tick()
        assertEquals(1, log.opened.size)
        elapsed += 1
        recorder.tick()
        recorder.tick()
        assertEquals(listOf("run1" to 0L, "run1" to 5_000L), log.opened.map { it.id to it.played })
        recorder.running(false)
        elapsed += 60_000
        recorder.tick()
        assertEquals("nothing new to save while paused", 2, log.opened.size)
    }

    @Test
    fun clipThatNeverStartedIsAnErrorWithNoTime() {
        recorder.failed(clip, 7)
        assertEquals(listOf(Triple("run1", 0L, Outcome.ERROR)), log.closed)
        assertFalse(recorder.isOpen)
    }

    @Test
    fun nothingIsLoggedWithoutTrustedTime() {
        clock.now = null
        recorder.start(clip, 7)
        recorder.failed(clip, 7)
        recorder.finish(Outcome.COMPLETE)
        assertTrue(log.opened.isEmpty() && log.closed.isEmpty())
    }
}

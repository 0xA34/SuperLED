package vn.toantrung.led.playback

import android.os.Looper
import androidx.media3.ui.PlayerView
import java.io.File
import java.time.Duration
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import vn.toantrung.led.protocol.FakeClock
import vn.toantrung.led.protocol.FakeMediaFiles
import vn.toantrung.led.protocol.FakePlayLog
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.Slot
import vn.toantrung.led.scheduler.Clip
import vn.toantrung.led.scheduler.Selection
import vn.toantrung.led.scheduler.Source

/**
 * Playlist handling on a real ExoPlayer. Robolectric has no decoder, so nothing really plays here;
 * [PlayRecorderTest] covers the play log and the emulator run covers real video.
 */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class BoxPlayerTest {
    private val context = RuntimeEnvironment.getApplication()
    private val log = FakePlayLog()
    private val recorder = PlayRecorder(log, FakeClock(1_000), { 0L }, { "run" })
    private val files = FakeMediaFiles(File("media"), mutableSetOf("a", "b", "c", "n"))
    private var now = 100_000L
    private lateinit var player: BoxPlayer

    @Before
    fun setUp() {
        player = BoxPlayer(context, PlayerView(context), files, recorder, log) { now }
        player.start()
    }

    @After
    fun tearDown() = player.release()

    private fun clip(id: String, position: Int, kind: String = "video") =
        Clip(FileEntry(id = id, name = id, kind = kind, sha = id, bytes = 1), 4, position)

    private val a = clip("a", 0)
    private val b = clip("b", 1, "image")
    private val c = clip("c", 2)

    private fun slot(vararg clips: Clip, id: String = "s") = Selection(1, Source.Scheduled(Slot(id = id)), clips.toList())

    private fun loaded() = List(player.exo!!.mediaItemCount) { player.exo!!.getMediaItemAt(it).mediaId }

    @Test
    fun playsTheWholeListAndImagesForTheirTime() {
        player.show(slot(a, b, c))
        assertEquals(listOf("a", "b", "c"), loaded())
        assertEquals(4_000L, player.exo!!.getMediaItemAt(1).localConfiguration!!.imageDurationMs)
        assertEquals(a, player.current)
        assertTrue(player.exo!!.playWhenReady)
    }

    @Test
    fun sameChoiceDoesNotRestart() {
        player.show(slot(a, b, c))
        player.exo!!.seekTo(2, 0)
        player.show(slot(a, b, c))
        assertEquals(c, player.current)
    }

    @Test
    fun anotherClipExpiringLeavesTheCurrentOneAlone() {
        player.show(slot(a, b, c))
        player.exo!!.seekTo(2, 0)
        player.show(slot(b, c))
        assertEquals(listOf("b", "c"), loaded())
        assertEquals(c, player.current)
        player.show(slot(a, b, c))
        assertEquals("valid again, back in its place", listOf("a", "b", "c"), loaded())
        assertEquals(c, player.current)
    }

    @Test
    fun expiredClipOnScreenGivesWayToTheNextValidOne() {
        player.show(slot(a, b, c))
        player.show(slot(b, c))
        assertEquals(b, player.current)
        player.exo!!.seekTo(1, 0)
        player.show(slot(b))
        assertEquals("the last one wraps round to the first", b, player.current)
        assertEquals(listOf("b"), loaded())
    }

    @Test
    fun nothingLeftOfTheOldListStartsTheNewOne() {
        player.show(slot(a))
        player.show(slot(c))
        assertEquals(listOf("c"), loaded())
        assertEquals(c, player.current)
    }

    @Test
    fun anotherSlotStartsFromItsFirstClip() {
        player.show(slot(a, b))
        player.exo!!.seekTo(1, 0)
        player.show(slot(a, b, id = "other"))
        assertEquals(a, player.current)
        player.show(Selection.NONE)
        assertNull(player.current)
        assertEquals(0, player.exo!!.mediaItemCount)
    }

    @Test
    fun brokenClipIsReportedOnceAndNamed() {
        player.show(slot(a, b))
        player.failed("ERROR_CODE_DECODING_FAILED")
        player.failed("ERROR_CODE_DECODING_FAILED")
        assertEquals(listOf(Triple("run", 0L, Outcome.ERROR)), log.closed)
        assertEquals("Không phát được a (ERROR_CODE_DECODING_FAILED)", player.problem)
        player.show(slot(b))
        assertEquals("", player.problem)
    }

    /** What PlayerActivity does twice a second: a slot with [clips], and c as the fallback. */
    private fun tick(vararg clips: Clip, version: Long = 1) {
        val ready = clips.filter { player.playable(it.file) }
        player.show(
            when {
                ready.isNotEmpty() -> Selection(version, Source.Scheduled(Slot(id = "s")), ready)
                player.playable(c.file) -> Selection(version, Source.Fallback, listOf(c))
                else -> Selection(version)
            }
        )
    }

    /** The clip on screen fails [times] times in a row; ExoPlayer moves on in between. */
    private fun fail(times: Int) =
        repeat(times) {
            player.failed("ERROR_CODE_DECODER_INIT_FAILED")
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(2))
        }

    @Test
    fun listInWhichNothingPlaysGivesWayToTheFallback() {
        tick(a, b)
        fail(3)
        tick(a, b)
        assertEquals("one more chance after a pause", listOf("a", "b"), loaded())
        fail(1)
        tick(a, b)
        assertEquals(listOf("c"), loaded())
        assertEquals(Source.Fallback, player.selection.source)
        assertTrue(player.problem, player.problem.contains("Không phát được a ") && player.problem.contains("Không phát được b "))
        assertEquals("each file logged once", 2, log.closed.size)
    }

    @Test
    fun listSetAsideIsTriedAgainLessAndLessOften() {
        tick(a)
        fail(2)
        for (wait in listOf(10_000L, 20_000L, 40_000L)) {
            now += wait - 1
            tick(a)
            assertEquals("still set aside", c, player.current)
            now += 1
            tick(a)
            assertEquals("tried again", a, player.current)
            fail(1) // once is enough by now
        }
        assertEquals(1, log.closed.size)
    }

    @Test
    fun newVersionGivesBrokenFilesAFreshTry() {
        tick(a)
        fail(2)
        tick(a)
        assertEquals(c, player.current)
        tick(a, version = 2)
        tick(a, version = 2)
        assertEquals(a, player.current)
        assertEquals("", player.problem)
    }

    @Test
    fun brokenFallbackLeavesTheIdleScreenAndComesBack() {
        tick()
        assertEquals(c, player.current)
        fail(2)
        tick()
        assertNull(player.current)
        assertTrue("the heartbeat still says why", player.problem.contains("Không phát được c "))
        now += 10_000
        tick()
        assertEquals(c, player.current)
    }

    @Test
    fun oneBrokenFileDoesNotSetTheOthersAside() {
        tick(a, b)
        fail(1)
        assertEquals(b, player.current)
        tick(a, b)
        assertEquals(listOf("a", "b"), loaded())
        assertTrue(player.playable(a.file) && player.playable(b.file))
    }

    @Test
    fun testPatternHoldsPlaybackThenStartsAfresh() {
        player.show(slot(a, b))
        player.exo!!.seekTo(1, 0)
        player.hold()
        assertNull(player.current)
        player.show(slot(c, id = "other"))
        assertEquals("nothing changes under the pattern", listOf("a", "b"), loaded())
        player.resume()
        player.show(slot(a, b))
        assertEquals(a, player.current)
        assertTrue(player.exo!!.playWhenReady)
    }

    @Test
    fun noticeThatNeverPlayedIsNotReportedAsEnded() {
        val notice = Notice("n1", 2_000, FileEntry(id = "n", sha = "n", bytes = 1))
        player.show(Selection(1, Source.Urgent(notice), listOf(Clip(notice.file, 10))))
        player.show(slot(a))
        assertTrue(log.notices.isEmpty())
    }
}

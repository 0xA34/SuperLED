package vn.toantrung.led.sync

import android.content.Context
import java.io.IOException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.awaitCancellation
import kotlinx.coroutines.launch
import kotlinx.coroutines.test.advanceTimeBy
import kotlinx.coroutines.test.runCurrent
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.SQLiteMode
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.PushChannel
import vn.toantrung.led.network.SocketEnd
import vn.toantrung.led.protocol.BeatReply
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.Push
import vn.toantrung.led.storage.BoxStore
import vn.toantrung.led.storage.Credentials

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
@SQLiteMode(SQLiteMode.Mode.NATIVE)
class BoxSyncTest {
    @get:Rule
    val tmp = TemporaryFolder()

    /** Each listen() takes the next scripted session; with none left it stays open silently. */
    private class ScriptedPush(vararg sessions: suspend ((Push) -> Unit) -> SocketEnd) : PushChannel {
        private val sessions = ArrayDeque(sessions.toList())
        var listens = 0

        override suspend fun listen(onPush: (Push) -> Unit): SocketEnd {
            listens++
            return sessions.removeFirstOrNull()?.invoke(onPush) ?: awaitCancellation()
        }
    }

    private val api = FakeDeviceApi()
    private lateinit var context: Context
    private lateinit var store: BoxStore
    private lateinit var cache: MediaCache
    private lateinit var clock: ServerClock
    private lateinit var credentials: Credentials
    private var revokedCalls = 0

    @Before
    fun setUp() {
        context = RuntimeEnvironment.getApplication()
        context.deleteDatabase(BoxStore.DB_NAME)
        context.getSharedPreferences("led", Context.MODE_PRIVATE).edit().clear().commit()
        store = BoxStore(context)
        cache = MediaCache(tmp.newFolder("media"), reserveBytes = 0, freeBytes = { 123 })
        clock = ServerClock(context.getSharedPreferences("led", Context.MODE_PRIVATE), bootCount = { 1 }, elapsed = { 0 }, wall = { 0 })
        credentials = Credentials(context).apply { savePairing("box-1", "tok") }
    }

    @After
    fun tearDown() = store.close()

    private fun boxSync(push: PushChannel = ScriptedPush(), playing: () -> String = { "media-1" }) =
        BoxSync(api, push, Syncer(api, store, cache, clock), store, cache, clock, credentials, playing, { revokedCalls++ })

    private fun play(i: Int) = PlayEvent("p$i", media = "m", version = 1, started = i.toLong(), played = 0, outcome = Outcome.UNKNOWN)

    private fun closedPlays(n: Int) = repeat(n) {
        store.open(play(it))
        store.close("p$it", 1_000, Outcome.COMPLETE)
    }

    @Test
    fun heartbeatReportsStateAndSetsTheClock() = runTest {
        api.beatReply = ApiResult.Ok(BeatReply(1_700_000_000_000))

        assertTrue(boxSync().tick())

        val beat = api.beats.single()
        assertEquals(0L, beat.active)
        assertEquals(123L, beat.free)
        assertEquals("media-1", beat.playing)
        assertEquals("waiting", beat.state)
        assertEquals(1_700_000_000_000, clock.nowMs())
    }

    @Test
    fun playsGoUpInBatchesOf250AndAreDeletedAfterOk() = runTest {
        closedPlays(300)

        boxSync().tick()

        assertEquals(listOf(250, 50), api.sentEvents.map { it.size })
        assertTrue(store.pendingPlays().isEmpty())
    }

    @Test
    fun playsStayWhenTheUploadFails() = runTest {
        closedPlays(3)
        api.eventsReply = ApiResult.Network(IOException("timeout"))

        assertTrue(boxSync().tick())

        assertEquals(3, store.pendingPlays().size)
    }

    @Test
    fun openPlaysAreNotSent() = runTest {
        store.open(play(1))
        boxSync().tick()
        assertTrue(api.sentEvents.isEmpty())
    }

    @Test
    fun noticeAckIsSentThenForgotten() = runTest {
        store.noticeState("n1", NoticeState.PLAYING)

        boxSync().tick()

        assertEquals(listOf(NoticeAck("n1", NoticeState.PLAYING)), api.acks)
        assertTrue(store.pendingAcks().isEmpty())
    }

    @Test
    fun acksOfEveryNoticeAreSent() = runTest {
        store.noticeState("a", NoticeState.ENDED)
        store.noticeState("b", NoticeState.RECEIVED)

        boxSync().tick()

        assertEquals(listOf(NoticeAck("a", NoticeState.ENDED), NoticeAck("b", NoticeState.RECEIVED)), api.acks)
        assertTrue(store.pendingAcks().isEmpty())
    }

    @Test
    fun lastContactIsTheServerTimeOfTheLastAnsweredBeat() = runTest {
        val sync = boxSync()
        assertNull(sync.lastContactMs.value)
        api.beatReply = ApiResult.Ok(BeatReply(1_700_000_000_000))
        sync.tick()
        api.beatReply = ApiResult.Network(IOException("refused"))
        sync.tick()
        assertEquals(1_700_000_000_000, sync.lastContactMs.value)
    }

    @Test
    fun errorInTheHeartbeatLoopIsReportedAndTheLoopGoesOn() = runTest {
        var calls = 0
        backgroundScope.launch { boxSync(playing = { if (calls++ == 0) throw IllegalStateException("boom") else "" }).run() }
        runCurrent()
        assertTrue(api.beats.isEmpty())

        advanceTimeBy(BoxSync.BEAT_MS + 1)

        assertEquals(1, api.beats.size)
        assertTrue(api.beats.single().error, api.beats.single().error.contains("boom"))
    }

    @Test
    fun errorInTheSyncLoopDoesNotStopTheHeartbeat() = runTest {
        api.manifestError = IllegalStateException("disk full")
        backgroundScope.launch { boxSync().run() }
        runCurrent()

        advanceTimeBy(2 * BoxSync.BEAT_MS + 1)

        assertEquals(3, api.beats.size)
        assertTrue(api.beats.last().error, api.beats.last().error.contains("disk full"))
        assertEquals("error", api.beats.last().state)
        assertTrue("the sync loop kept retrying", api.manifestCalls > 1)
    }

    @Test
    fun offlineHeartbeatSendsNothingElse() = runTest {
        closedPlays(1)
        api.beatReply = ApiResult.Network(IOException("refused"))

        assertTrue(boxSync().tick())

        assertTrue(api.sentEvents.isEmpty())
        assertEquals(1, store.pendingPlays().size)
    }

    @Test
    fun revokedHeartbeatWipesEverything() = runTest {
        api.manifest = ApiResult.Ok(Manifest(version = 1, files = mapOf("a" to api.serve("a", "abc".toByteArray()))))
        Syncer(api, store, cache, clock).run()
        closedPlays(2)
        api.beatReply = ApiResult.Revoked

        boxSync().run() // returns once revoked

        assertFalse(credentials.paired)
        assertEquals("", credentials.boxId)
        assertNull(store.active())
        assertTrue(store.pendingPlays().isEmpty())
        assertEquals(0, cache.dir.listFiles()!!.size)
        assertEquals(1, revokedCalls)
    }

    @Test
    fun revokedSocketWipesToo() = runTest {
        boxSync(ScriptedPush({ SocketEnd.Revoked })).run()
        assertFalse(credentials.paired)
        assertEquals(1, revokedCalls)
    }

    @Test
    fun pushStartsASyncAtOnce() = runTest {
        val sync = boxSync(ScriptedPush({ onPush -> onPush(Push(version = 2)); awaitCancellation() }))
        backgroundScope.launch { sync.run() }
        runCurrent()
        assertEquals("first pass, then one for the push", 2, api.manifestCalls)
    }

    @Test
    fun syncRepeatsEvery15sAndBacksOffAfterFailures() = runTest {
        backgroundScope.launch { boxSync().run() }
        runCurrent()
        assertEquals(1, api.manifestCalls)
        advanceTimeBy(BoxSync.SYNC_MS + 1)
        assertEquals(2, api.manifestCalls)

        api.manifest = ApiResult.Network(IOException("refused"))
        advanceTimeBy(BoxSync.SYNC_MS + 1) // fails: next try in 2 s, then 4 s
        assertEquals(3, api.manifestCalls)
        advanceTimeBy(2_001)
        assertEquals(4, api.manifestCalls)
        advanceTimeBy(2_000)
        assertEquals(4, api.manifestCalls)
        advanceTimeBy(2_001)
        assertEquals(5, api.manifestCalls)
    }

    @Test
    fun socketReconnectsWithBackoff() = runTest {
        val down: suspend ((Push) -> Unit) -> SocketEnd = { SocketEnd.Closed(opened = false) }
        val push = ScriptedPush(down, down, down)
        backgroundScope.launch { boxSync(push).run() }
        runCurrent()
        assertEquals(1, push.listens)
        advanceTimeBy(4_001) // 2 s << 1
        assertEquals(2, push.listens)
        advanceTimeBy(8_001) // 2 s << 2
        assertEquals(3, push.listens)
    }
}

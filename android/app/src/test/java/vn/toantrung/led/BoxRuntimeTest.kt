package vn.toantrung.led

import android.app.Application
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.CopyOnWriteArrayList
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.mockwebserver.Dispatcher
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.RecordedRequest
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.SQLiteMode
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.FakeMediaFiles
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.Plan
import vn.toantrung.led.protocol.WireJson
import vn.toantrung.led.storage.BoxStore
import vn.toantrung.led.storage.Credentials

/** The whole data side wired together, against a fake server over real HTTP. */
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
@SQLiteMode(SQLiteMode.Mode.NATIVE)
class BoxRuntimeTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    private val server = FakeServer()
    private lateinit var runtime: BoxRuntime

    /** Approves every Box at once and hands out one video. */
    private class FakeServer : Dispatcher() {
        val web = MockWebServer().also { it.dispatcher = this }
        val beats = CopyOnWriteArrayList<Beat>()
        val events = CopyOnWriteArrayList<String>()
        @Volatile var revoked = false
        @Volatile var pairStart = 200
        val url: String get() = web.url("/").toString().trimEnd('/')

        private val video = ByteArray(2_000) { it.toByte() }
        private val sha = MessageDigest.getInstance("SHA-256").digest(video).joinToString("") { "%02x".format(it) }
        val file = FileEntry(id = "m1", name = "intro.mp4", sha = sha, bytes = video.size.toLong())
        private val manifest = Manifest(5, plan = Plan(fallback = "m1"), files = mapOf("m1" to file))

        override fun dispatch(request: RecordedRequest): MockResponse {
            val path = request.path.orEmpty()
            if (path.startsWith("/api/box/") && revoked) return MockResponse().setResponseCode(401)
            return when (path) {
                "/api/pair/start" ->
                    if (pairStart == 200) json("""{"Code":"042917","Proof":"p","Expires":1}""") else MockResponse().setResponseCode(pairStart)
                "/api/pair/poll" -> json("""{"id":"box1","token":"secret"}""")
                "/api/box/beat" -> {
                    beats += WireJson.decodeFromString(Beat.serializer(), request.body.readUtf8())
                    json("""{"now":1765526400000}""")
                }
                "/api/box/manifest" -> json(WireJson.encodeToString(Manifest.serializer(), manifest))
                "/api/box/notice" -> json("{}")
                "/api/box/events" -> {
                    events += request.body.readUtf8()
                    json("""{"ok":true}""")
                }
                "/api/box/file/m1" -> MockResponse().setBody(Buffer().write(video))
                else -> MockResponse().setResponseCode(404)
            }
        }

        private fun json(body: String) = MockResponse().setBody(body)
    }

    @Before
    fun setUp() {
        app.deleteDatabase(BoxStore.DB_NAME)
        server.web.start()
        runtime = BoxRuntime(app)
    }

    @After
    fun tearDown() = runBlocking {
        runtime.close()
        server.web.shutdown()
    }

    private suspend fun <T> Flow<T>.await(check: (T) -> Boolean): T = withTimeout(15_000) { first(check) }

    private fun pairAndLoad() = runBlocking {
        runtime.connect(server.url)
        val session = runtime.session.await { it != null }!!
        session.source.active.await { it?.version == 5L }
        session
    }

    @Test
    fun pairsThenDownloadsThenPlaysFromDisk() {
        val session = pairAndLoad()
        assertTrue(runtime.paired)
        assertEquals("box1", session.boxId)
        assertEquals("the code is gone once paired", "", runtime.pairing.value.code)
        assertEquals(2_000L, runtime.files.fileFor(server.file)?.length())
        assertEquals(server.url, Credentials(app).server)
    }

    @Test
    fun showsTheCodeAndWhyThereIsNone() = runBlocking {
        server.pairStart = 429
        runtime.connect(server.url)
        val limited = runtime.pairing.await { it.problem.isNotEmpty() }
        assertTrue(limited.problem, limited.problem.contains("giới hạn"))
        assertEquals("", limited.code)
        server.pairStart = 200
        runtime.close()
        runtime = BoxRuntime(app)
        runtime.start()
        assertEquals("042917", runtime.pairing.await { it.code.isNotEmpty() }.code)
    }

    @Test
    fun savedPairingAndScheduleComeBackWithoutTheServer() {
        pairAndLoad()
        runBlocking { runtime.close() }
        server.web.shutdown()
        runtime = BoxRuntime(app)
        runtime.start()
        runBlocking {
            val session = runtime.session.await { it != null }!!
            assertEquals(5L, session.source.active.value?.version)
            assertEquals("box1", session.boxId)
        }
    }

    @Test
    fun playProblemGoesOutWithTheHeartbeat() {
        runtime.playing = "intro.mp4"
        runtime.playProblem = "Không phát được intro.mp4"
        pairAndLoad()
        assertEquals("intro.mp4", server.beats.first().playing)
        assertEquals("Không phát được intro.mp4", server.beats.first().error)
    }

    @Test
    fun revokedBoxIsWipedAndLogsNothingMore() {
        val session = pairAndLoad()
        server.pairStart = 500
        server.revoked = true
        val play = PlayEvent("run1", "m1", "", 5, 1, 0, Outcome.UNKNOWN)
        runtime.log.open(play)
        runBlocking { runtime.session.await { it == null } }
        runtime.log.open(play.copy(id = "run2"))
        runBlocking { runtime.pairing.await { it.problem.isNotEmpty() } }
        assertFalse(runtime.paired)
        assertNull(session.source.active.value)
        assertNull(runtime.files.fileFor(server.file))
        assertEquals("the address stays", server.url, runtime.server)
        val store = BoxStore(app)
        store.recover()
        assertTrue(store.pendingPlays().isEmpty())
        assertNull(store.active())
        store.close()
    }

    /** The power went out after the token was dropped but before the data was. */
    @Test
    fun leftoversOfAnEarlierPairingAreWipedBeforePairing() {
        val store = BoxStore(app)
        store.activate(Manifest(50), FakeMediaFiles(File("media"))) // a higher version than the server hands out
        store.open(PlayEvent("old", "x", "", 50, 1, 0, Outcome.UNKNOWN))
        store.noticeState("old", NoticeState.PLAYING)
        store.close()
        val session = pairAndLoad()
        assertEquals(5L, session.source.active.value?.version)
        val after = BoxStore(app)
        after.recover()
        assertTrue(after.pendingPlays().isEmpty())
        assertTrue(after.pendingAcks().isEmpty())
        after.close()
        assertTrue("old plays must not reach the server: ${server.events}", server.events.isEmpty())
    }

    @Test
    fun movingToAnotherServerStartsOver() {
        pairAndLoad()
        val other = FakeServer().apply { pairStart = 500; web.start() }
        try {
            runtime.connect(other.url)
            runBlocking { runtime.pairing.await { it.problem.isNotEmpty() } }
            assertEquals(other.url, runtime.server)
            assertFalse(runtime.paired)
            assertNull(runtime.session.value)
            assertNull(runtime.files.fileFor(server.file))
        } finally {
            other.web.shutdown()
        }
    }

    @Test
    fun sameServerAgainKeepsThePairing() {
        val session = pairAndLoad()
        runtime.connect(server.url)
        assertEquals(session, runtime.session.value)
    }
}

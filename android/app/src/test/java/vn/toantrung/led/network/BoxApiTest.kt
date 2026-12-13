package vn.toantrung.led.network

import java.util.concurrent.TimeUnit
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okhttp3.mockwebserver.SocketPolicy
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.Meta
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PairTicket
import vn.toantrung.led.protocol.PlayEvent

class BoxApiTest {
    private lateinit var server: MockWebServer
    private lateinit var api: BoxApi
    private var token = "tok-1"

    @Before
    fun setUp() {
        server = MockWebServer()
        server.start()
        val http = OkHttpClient.Builder().readTimeout(2, TimeUnit.SECONDS).build()
        api = BoxApi(server.url("/").toString(), http, { token })
    }

    @After
    fun tearDown() {
        server.shutdown()
    }

    private fun json(code: Int, body: String) =
        MockResponse().setResponseCode(code).setHeader("Content-Type", "application/json").setBody(body)

    @Test
    fun boxCallsSendBearerTokenAndParseReply() = runTest {
        server.enqueue(json(200, """{"now":1765500000000}"""))
        val r = api.beat(Beat(active = 3, received = 4, free = 1024, state = "ready"))
        assertEquals(1765500000000L, (r as ApiResult.Ok).value.now)
        val req = server.takeRequest()
        assertEquals("/api/box/beat", req.path)
        assertEquals("Bearer tok-1", req.getHeader("Authorization"))
        assertTrue(req.body.readUtf8().contains("\"Active\":3"))
    }

    @Test
    fun pairCallsSendNoToken() = runTest {
        server.enqueue(json(200, """{"Code":"123456","Proof":"p","Expires":5}"""))
        val r = api.pairStart(Meta("Box"))
        assertEquals("123456", (r as ApiResult.Ok).value.code)
        assertNull(server.takeRequest().getHeader("Authorization"))
    }

    @Test
    fun unauthorizedOnBoxApiMeansRevoked() = runTest {
        server.enqueue(json(401, """{"error":"Phiên đăng nhập đã hết hạn."}"""))
        assertEquals(ApiResult.Revoked, api.manifest())
    }

    @Test
    fun goneOnPollMeansNewCode() = runTest {
        server.enqueue(json(410, """{"error":"Mã đã dùng hoặc hết hạn."}"""))
        assertEquals(ApiResult.Gone, api.pairPoll(PairTicket("1", "p", 0)))
    }

    @Test
    fun rateLimited() = runTest {
        server.enqueue(json(429, """{"error":"Chờ một phút."}"""))
        assertEquals(ApiResult.TooManyRequests, api.pairStart(Meta("Box")))
    }

    @Test
    fun otherErrorsCarryServerMessage() = runTest {
        server.enqueue(json(400, """{"error":"Thông tin nhận diện Box không hợp lệ."}"""))
        assertEquals(ApiResult.Http(400, "Thông tin nhận diện Box không hợp lệ."), api.pairStart(Meta("Box")))
    }

    @Test
    fun brokenConnectionIsNetworkError() = runTest {
        server.enqueue(MockResponse().setSocketPolicy(SocketPolicy.DISCONNECT_AT_START))
        assertTrue(api.manifest() is ApiResult.Network)
    }

    @Test
    fun nonJsonReplyIsNetworkError() = runTest {
        server.enqueue(MockResponse().setResponseCode(200).setBody("<html>proxy</html>"))
        assertTrue(api.manifest() is ApiResult.Network)
    }

    @Test
    fun emptyNoticeIsNull() = runTest {
        server.enqueue(json(200, "{}"))
        assertNull((api.notice() as ApiResult.Ok).value)
    }

    @Test
    fun activeNoticeIsParsed() = runTest {
        server.enqueue(
            json(
                200,
                """{"id":"n1","until":99,"file":{"ID":"m1","Name":"a","Kind":"image","SHA":"ab","Tag":"","Bytes":3,"ValidFrom":0,"ValidUntil":0,"Seconds":0}}""",
            )
        )
        val n = (api.notice() as ApiResult.Ok).value!!
        assertEquals("n1", n.id)
        assertEquals("m1", n.file.id)
    }

    @Test
    fun ackAndEventsPostToServer() = runTest {
        server.enqueue(json(200, """{"status":"ok"}"""))
        server.enqueue(json(200, """{"status":"ok"}"""))
        assertEquals(ApiResult.Ok(Unit), api.ackNotice(NoticeAck("n1", NoticeState.ENDED)))
        assertEquals(
            ApiResult.Ok(Unit),
            api.sendEvents(listOf(PlayEvent("e1", "m1", "", 1, 10, 20, Outcome.COMPLETE))),
        )
        assertEquals("/api/box/notice", server.takeRequest().path)
        val events = server.takeRequest()
        assertEquals("/api/box/events", events.path)
        assertTrue(events.body.readUtf8().startsWith("[{\"ID\":\"e1\""))
    }

    @Test(expected = IllegalArgumentException::class)
    fun refusesBatchLargerThanServerLimit() = runTest {
        api.sendEvents(List(251) { PlayEvent("e$it", "m", "", 1, 1, 0, Outcome.COMPLETE) })
    }

    @Test
    fun trailingSlashInBaseUrlIsIgnored() = runTest {
        server.enqueue(json(200, """{"Version":0,"Files":{}}"""))
        val withSlash = BoxApi(server.url("/").toString() + "/", OkHttpClient(), { token })
        assertTrue(withSlash.manifest() is ApiResult.Ok)
        assertEquals("/api/box/manifest", server.takeRequest().path)
    }

    @Test
    fun fileStreamsBodyWithToken() = runTest {
        server.enqueue(MockResponse().setBody("video-bytes"))
        val r = api.file("f1") { it.readBytes().decodeToString() }
        assertEquals("video-bytes", (r as ApiResult.Ok).value)
        val req = server.takeRequest()
        assertEquals("/api/box/file/f1", req.path)
        assertEquals("Bearer tok-1", req.getHeader("Authorization"))
    }

    @Test
    fun fileOnRevokedTokenIsRevoked() = runTest {
        server.enqueue(json(401, """{"error":"revoked"}"""))
        var called = false
        val r = api.file("f1") { called = true }
        assertEquals(ApiResult.Revoked, r)
        assertTrue(!called)
    }

    @Test
    fun fileCutMidStreamIsNetworkError() = runTest {
        server.enqueue(MockResponse().setBody("x".repeat(100_000)).setSocketPolicy(SocketPolicy.DISCONNECT_DURING_RESPONSE_BODY))
        val r = api.file("f1") { it.readBytes() }
        assertTrue(r is ApiResult.Network)
    }
}

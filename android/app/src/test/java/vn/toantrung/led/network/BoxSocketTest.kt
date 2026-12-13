package vn.toantrung.led.network

import java.util.concurrent.TimeUnit
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.withTimeout
import okhttp3.OkHttpClient
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Test
import vn.toantrung.led.protocol.Push

class BoxSocketTest {
    private val server = MockWebServer()
    private val http = OkHttpClient.Builder().connectTimeout(2, TimeUnit.SECONDS).build()

    @After
    fun tearDown() = server.shutdown()

    private fun socket() = BoxSocket(server.url("/").toString(), http, { "tok" })

    private fun listen(s: BoxSocket, pushes: MutableList<Push>) = runBlocking {
        withTimeout(10_000) { s.listen { synchronized(pushes) { pushes += it } } }
    }

    @Test
    fun deliversPushesUntilTheServerCloses() {
        server.enqueue(
            MockResponse().withWebSocketUpgrade(
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        webSocket.send("""{"version":3,"notice":"n1"}""")
                        webSocket.send("not json")
                        webSocket.close(1000, "bye")
                    }
                },
            ),
        )
        val pushes = mutableListOf<Push>()

        val end = listen(socket(), pushes)

        assertEquals(SocketEnd.Closed(opened = true), end)
        assertEquals(listOf(Push(3, "n1")), pushes)
        val req = server.takeRequest()
        assertEquals("/api/box/ws", req.path)
        assertEquals("Bearer tok", req.getHeader("Authorization"))
    }

    @Test
    fun handshake401IsRevoked() {
        server.enqueue(MockResponse().setResponseCode(401))
        assertEquals(SocketEnd.Revoked, listen(socket(), mutableListOf()))
    }

    @Test
    fun otherHandshakeErrorIsAPlainFailure() {
        server.enqueue(MockResponse().setResponseCode(502))
        assertEquals(SocketEnd.Closed(opened = false), listen(socket(), mutableListOf()))
    }

    @Test
    fun serverDownIsAPlainFailure() {
        val s = socket()
        server.shutdown()
        assertEquals(SocketEnd.Closed(opened = false), listen(s, mutableListOf()))
    }
}

package vn.toantrung.led.network

import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.coroutines.resume
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.serialization.json.Json
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.Response
import okhttp3.WebSocket
import okhttp3.WebSocketListener
import vn.toantrung.led.protocol.Push
import vn.toantrung.led.protocol.WireJson

/** How one WebSocket session ended. */
sealed interface SocketEnd {
    /** Closed or failed. [opened] says whether the handshake had succeeded first. */
    data class Closed(val opened: Boolean) : SocketEnd

    /** The handshake was refused with 401: the token was revoked. */
    data object Revoked : SocketEnd
}

/** The push channel of a paired Box, split out so sync/ can be tested without a socket. */
interface PushChannel {
    /** Opens one session, calls [onPush] for each message and returns when the session ends. */
    suspend fun listen(onPush: (Push) -> Unit): SocketEnd
}

/**
 * `GET /api/box/ws`: the server sends `{version, notice}` whenever either changes, and a ping
 * every 3 s. Our own ping every [PING_SECONDS] notices a dead link the server never closed.
 */
class BoxSocket(
    baseUrl: String,
    http: OkHttpClient,
    private val token: () -> String,
    private val json: Json = WireJson,
) : PushChannel {
    private val url = baseUrl.trimEnd('/') + "/api/box/ws"
    private val http = http.newBuilder().pingInterval(PING_SECONDS, TimeUnit.SECONDS).build()

    override suspend fun listen(onPush: (Push) -> Unit): SocketEnd =
        suspendCancellableCoroutine { cont ->
            val done = AtomicBoolean()
            val opened = AtomicBoolean()
            fun end(result: SocketEnd) {
                if (done.compareAndSet(false, true)) cont.resume(result)
            }
            val request = Request.Builder().url(url).header("Authorization", "Bearer " + token()).build()
            val socket = http.newWebSocket(
                request,
                object : WebSocketListener() {
                    override fun onOpen(webSocket: WebSocket, response: Response) {
                        opened.set(true)
                    }

                    override fun onMessage(webSocket: WebSocket, text: String) {
                        runCatching { json.decodeFromString(Push.serializer(), text) }.onSuccess(onPush)
                    }

                    override fun onClosing(webSocket: WebSocket, code: Int, reason: String) {
                        webSocket.close(code, null)
                        end(SocketEnd.Closed(opened.get()))
                    }

                    override fun onClosed(webSocket: WebSocket, code: Int, reason: String) =
                        end(SocketEnd.Closed(opened.get()))

                    override fun onFailure(webSocket: WebSocket, t: Throwable, response: Response?) =
                        end(if (response?.code == 401) SocketEnd.Revoked else SocketEnd.Closed(opened.get()))
                },
            )
            cont.invokeOnCancellation { socket.cancel() }
        }

    private companion object {
        const val PING_SECONDS = 15L
    }
}

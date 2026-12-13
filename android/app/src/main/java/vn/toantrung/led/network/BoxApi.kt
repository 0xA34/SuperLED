package vn.toantrung.led.network

import java.io.IOException
import java.io.InputStream
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import kotlinx.serialization.KSerializer
import kotlinx.serialization.Serializable
import kotlinx.serialization.SerializationException
import kotlinx.serialization.builtins.ListSerializer
import kotlinx.serialization.json.Json
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.BeatReply
import vn.toantrung.led.protocol.ErrorBody
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.MAX_EVENT_BATCH
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.Meta
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.PairPollReply
import vn.toantrung.led.protocol.PairTicket
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.WireJson

/** Outcome of one API call. Failures are values so callers must handle each case. */
sealed interface ApiResult<out T> {
    data class Ok<T>(val value: T) : ApiResult<T>

    /** 401 on `/api/box/...`: the token was revoked. Wipe it and go back to pairing. */
    data object Revoked : ApiResult<Nothing>

    /** 410 on pair poll: the code was used or expired. Ask for a new one. */
    data object Gone : ApiResult<Nothing>

    /** 429: the server rate limit (pair start is 15 per minute per IP). */
    data object TooManyRequests : ApiResult<Nothing>

    /** Any other non-2xx reply. [message] comes from the server's `{"error": ...}` body. */
    data class Http(val code: Int, val message: String) : ApiResult<Nothing>

    /** No reply: connection refused, timeout, DNS, cut mid-body, bad JSON. */
    data class Network(val cause: IOException) : ApiResult<Nothing>
}

/** Transforms the value of a successful result; failures pass through unchanged. */
inline fun <A, B> ApiResult<A>.map(transform: (A) -> B): ApiResult<B> =
    when (this) {
        is ApiResult.Ok -> ApiResult.Ok(transform(value))
        is ApiResult.Revoked -> this
        is ApiResult.Gone -> this
        is ApiResult.TooManyRequests -> this
        is ApiResult.Http -> this
        is ApiResult.Network -> this
    }

/** The two calls pairing needs, split out so the pairing flow can be tested without HTTP. */
interface PairingApi {
    suspend fun pairStart(meta: Meta): ApiResult<PairTicket>

    suspend fun pairPoll(ticket: PairTicket): ApiResult<PairPollReply>
}

/** The `/api/box/...` calls of a paired Box, split out so sync/ can be tested without HTTP. */
interface DeviceApi {
    suspend fun beat(beat: Beat): ApiResult<BeatReply>

    suspend fun manifest(): ApiResult<Manifest>

    suspend fun notice(): ApiResult<Notice?>

    suspend fun ackNotice(ack: NoticeAck): ApiResult<Unit>

    suspend fun sendEvents(events: List<PlayEvent>): ApiResult<Unit>

    suspend fun <T> file(id: String, consume: (InputStream) -> T): ApiResult<T>
}

/**
 * Typed client for the device API of `server/`.
 *
 * @param baseUrl server address typed on the Box, e.g. `http://192.168.1.20:8879`.
 * @param token current device token; only used by `/api/box/...` calls.
 */
class BoxApi(
    baseUrl: String,
    private val http: OkHttpClient,
    private val token: () -> String,
    private val json: Json = WireJson,
) : PairingApi, DeviceApi {
    private val base = baseUrl.trimEnd('/')

    override suspend fun pairStart(meta: Meta): ApiResult<PairTicket> =
        post("/api/pair/start", json.encodeToString(Meta.serializer(), meta), PairTicket.serializer())

    override suspend fun pairPoll(ticket: PairTicket): ApiResult<PairPollReply> =
        post(
            "/api/pair/poll",
            json.encodeToString(PairTicket.serializer(), ticket),
            PairPollReply.serializer(),
        )

    override suspend fun beat(beat: Beat): ApiResult<BeatReply> =
        post("/api/box/beat", json.encodeToString(Beat.serializer(), beat), BeatReply.serializer())

    override suspend fun manifest(): ApiResult<Manifest> = get("/api/box/manifest", Manifest.serializer())

    /** The active notice, or null when the server replies `{}`. */
    override suspend fun notice(): ApiResult<Notice?> =
        get("/api/box/notice", NoticeOrEmpty.serializer()).map { it.toNotice() }

    override suspend fun ackNotice(ack: NoticeAck): ApiResult<Unit> =
        post("/api/box/notice", json.encodeToString(NoticeAck.serializer(), ack), null)

    override suspend fun sendEvents(events: List<PlayEvent>): ApiResult<Unit> {
        require(events.size <= MAX_EVENT_BATCH) { "At most $MAX_EVENT_BATCH events per batch" }
        return post(
            "/api/box/events",
            json.encodeToString(ListSerializer(PlayEvent.serializer()), events),
            null,
        )
    }

    /**
     * Streams `GET /api/box/file/{id}` into [consume]. The server has no Range support, so every
     * call starts at byte 0. An [IOException] thrown by [consume] becomes [ApiResult.Network], so
     * [consume] must report its own write errors (as `MediaCache.store` does with `DiskError`).
     */
    override suspend fun <T> file(id: String, consume: (InputStream) -> T): ApiResult<T> =
        withContext(Dispatchers.IO) {
            val path = "/api/box/file/$id"
            try {
                http.newCall(request(path).get().build()).execute().use { r ->
                    val body = r.body
                    if (r.isSuccessful && body != null) ApiResult.Ok(consume(body.byteStream()))
                    else failure(r, path, body?.string().orEmpty())
                }
            } catch (e: IOException) {
                ApiResult.Network(e)
            }
        }

    private suspend fun <T> get(path: String, reply: KSerializer<T>): ApiResult<T> =
        call(request(path).get().build(), path, reply)

    private suspend fun <T> post(path: String, body: String, reply: KSerializer<T>?): ApiResult<T> =
        call(request(path).post(body.toRequestBody(JSON)).build(), path, reply)

    private fun request(path: String): Request.Builder {
        val b = Request.Builder().url(base + path)
        if (path.startsWith(BOX_PREFIX)) b.header("Authorization", "Bearer " + token())
        return b
    }

    @Suppress("UNCHECKED_CAST")
    private suspend fun <T> call(req: Request, path: String, reply: KSerializer<T>?): ApiResult<T> =
        withContext(Dispatchers.IO) {
            try {
                http.newCall(req).execute().use { r ->
                    val text = r.body?.string().orEmpty()
                    if (r.isSuccessful) {
                        ApiResult.Ok(if (reply == null) Unit as T else json.decodeFromString(reply, text))
                    } else {
                        failure(r, path, text)
                    }
                }
            } catch (e: IOException) {
                ApiResult.Network(e)
            } catch (e: SerializationException) {
                ApiResult.Network(IOException("Bad reply from $path", e))
            }
        }

    private fun failure(r: Response, path: String, text: String): ApiResult<Nothing> =
        when {
            r.code == 401 && path.startsWith(BOX_PREFIX) -> ApiResult.Revoked
            r.code == 410 -> ApiResult.Gone
            r.code == 429 -> ApiResult.TooManyRequests
            else -> ApiResult.Http(r.code, errorMessage(r, text))
        }

    private fun errorMessage(r: Response, text: String): String =
        runCatching { json.decodeFromString(ErrorBody.serializer(), text).error }
            .getOrNull()
            ?.takeIf { it.isNotBlank() }
            ?: "HTTP ${r.code}"

    @Serializable
    private data class NoticeOrEmpty(
        val id: String? = null,
        val until: Long = 0,
        val file: FileEntry? = null,
    ) {
        fun toNotice(): Notice? =
            if (id.isNullOrEmpty() || file == null) null else Notice(id, until, file)
    }

    private companion object {
        const val BOX_PREFIX = "/api/box/"
        val JSON = "application/json".toMediaType()
    }
}

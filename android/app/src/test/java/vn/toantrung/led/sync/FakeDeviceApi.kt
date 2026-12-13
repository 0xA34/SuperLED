package vn.toantrung.led.sync

import java.io.InputStream
import java.security.MessageDigest
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.DeviceApi
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.BeatReply
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.PlayEvent

/** Scriptable [DeviceApi]: set the replies, then read what the Box sent. */
class FakeDeviceApi : DeviceApi {
    var manifest: ApiResult<Manifest> = ApiResult.Ok(Manifest())
    var notice: ApiResult<Notice?> = ApiResult.Ok(null)
    var beatReply: ApiResult<BeatReply> = ApiResult.Ok(BeatReply(1_000_000))
    var eventsReply: ApiResult<Unit> = ApiResult.Ok(Unit)
    var ackReply: ApiResult<Unit> = ApiResult.Ok(Unit)

    /** Thrown by [manifest] instead of answering, to test unexpected errors. */
    var manifestError: RuntimeException? = null

    /** Bytes served for each file id. A missing id answers 404. */
    val bodies = mutableMapOf<String, ByteArray>()

    val beats = mutableListOf<Beat>()
    val sentEvents = mutableListOf<List<PlayEvent>>()
    val acks = mutableListOf<NoticeAck>()
    val downloaded = mutableListOf<String>()
    var manifestCalls = 0

    override suspend fun beat(beat: Beat): ApiResult<BeatReply> {
        beats += beat
        return beatReply
    }

    override suspend fun manifest(): ApiResult<Manifest> {
        manifestCalls++
        manifestError?.let { throw it }
        return manifest
    }

    override suspend fun notice(): ApiResult<Notice?> = notice

    override suspend fun ackNotice(ack: NoticeAck): ApiResult<Unit> {
        acks += ack
        return ackReply
    }

    override suspend fun sendEvents(events: List<PlayEvent>): ApiResult<Unit> {
        sentEvents += events
        return eventsReply
    }

    override suspend fun <T> file(id: String, consume: (InputStream) -> T): ApiResult<T> {
        downloaded += id
        val body = bodies[id] ?: return ApiResult.Http(404, "not found")
        return ApiResult.Ok(consume(body.inputStream()))
    }

    /** A video entry whose size and SHA-256 match [body], served from now on. */
    fun serve(id: String, body: ByteArray): FileEntry {
        bodies[id] = body
        val sha = MediaCache.hex(MessageDigest.getInstance("SHA-256").digest(body))
        return FileEntry(id = id, name = "$id.mp4", sha = sha, bytes = body.size.toLong())
    }
}

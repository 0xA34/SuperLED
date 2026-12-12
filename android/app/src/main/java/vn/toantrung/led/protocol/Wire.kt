package vn.toantrung.led.protocol

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.Json

/**
 * Wire models for the device API in `server/` (devices.go, ops.go, plans.go, admin.go).
 *
 * The Go structs have no JSON tags, so most field names are capitalized exactly like the
 * Go fields. Go encodes nil slices and maps as `null`; [WireJson] turns those into the
 * defaults below.
 */
val WireJson = Json {
    ignoreUnknownKeys = true
    coerceInputValues = true
    explicitNulls = false
    encodeDefaults = true
}

/** Sent when pairing starts: `Meta` in devices.go. */
@Serializable
data class Meta(
    @SerialName("Name") val name: String,
    @SerialName("IP") val ip: String = "",
    @SerialName("SDK") val sdk: String = "",
    @SerialName("Hardware") val hardware: String = "",
    @SerialName("Size") val size: String = "",
)

/** Reply of `POST /api/pair/start`: `Pair` in devices.go. [expires] is server epoch ms. */
@Serializable
data class PairTicket(
    @SerialName("Code") val code: String,
    @SerialName("Proof") val proof: String,
    @SerialName("Expires") val expires: Long,
)

/** Reply of `POST /api/pair/poll`: either `{pending:true}` or `{id, token}`. */
@Serializable
data class PairPollReply(
    val pending: Boolean = false,
    val id: String? = null,
    val token: String? = null,
)

@Serializable
data class Config(
    @SerialName("Zone") val zone: String = "Asia/Ho_Chi_Minh",
    @SerialName("Width") val width: Int = 1920,
    @SerialName("Height") val height: Int = 1080,
    @SerialName("X") val x: Int = 0,
    @SerialName("Y") val y: Int = 0,
    @SerialName("W") val w: Int = 1920,
    @SerialName("H") val h: Int = 1080,
    @SerialName("Fit") val fit: String = "contain",
    /** Download window start `HH:mm`, empty = always open. */
    @SerialName("From") val from: String = "",
    @SerialName("To") val to: String = "",
    @SerialName("BoxKbps") val boxKbps: Int = 0,
    @SerialName("SiteKbps") val siteKbps: Int = 0,
)

@Serializable
data class Item(
    @SerialName("Media") val media: String,
    @SerialName("Seconds") val seconds: Int = 0,
)

/** A playlist (`List` in plans.go). */
@Serializable
data class MediaList(
    @SerialName("ID") val id: String,
    @SerialName("Name") val name: String = "",
    @SerialName("Items") val items: List<Item> = emptyList(),
)

/** A time slot. Empty [box] = whole unit; [first]/[last] are `yyyy-MM-dd`, [days] ISO 1..7. */
@Serializable
data class Slot(
    @SerialName("ID") val id: String,
    @SerialName("Name") val name: String = "",
    @SerialName("Box") val box: String = "",
    @SerialName("List") val list: String = "",
    @SerialName("Start") val start: String = "",
    @SerialName("End") val end: String = "",
    @SerialName("First") val first: String = "",
    @SerialName("Last") val last: String = "",
    @SerialName("Days") val days: List<Int> = emptyList(),
    @SerialName("Priority") val priority: Int = 0,
)

@Serializable
data class Plan(
    @SerialName("Lists") val lists: List<MediaList> = emptyList(),
    @SerialName("Slots") val slots: List<Slot> = emptyList(),
    /** Media id played when no slot matches. */
    @SerialName("Fallback") val fallback: String = "",
)

/** One playable file (`File` in plans.go). [kind] is `video` (MP4) or `image` (PNG). */
@Serializable
data class FileEntry(
    @SerialName("ID") val id: String,
    @SerialName("Name") val name: String = "",
    @SerialName("Kind") val kind: String = "video",
    @SerialName("SHA") val sha: String,
    @SerialName("Tag") val tag: String = "",
    @SerialName("Bytes") val bytes: Long,
    /** Epoch ms; 0 = no limit. */
    @SerialName("ValidFrom") val validFrom: Long = 0,
    @SerialName("ValidUntil") val validUntil: Long = 0,
    @SerialName("Seconds") val seconds: Double = 0.0,
)

/** Reply of `GET /api/box/manifest`. Version 0 = nothing published yet. */
@Serializable
data class Manifest(
    @SerialName("Version") val version: Long = 0,
    @SerialName("Config") val config: Config = Config(),
    @SerialName("Plan") val plan: Plan = Plan(),
    @SerialName("Files") val files: Map<String, FileEntry> = emptyMap(),
)

/** Body of `POST /api/box/beat`. */
@Serializable
data class Beat(
    @SerialName("Active") val active: Long,
    @SerialName("Received") val received: Long,
    @SerialName("Free") val free: Long,
    @SerialName("Playing") val playing: String = "",
    @SerialName("State") val state: String = "",
    @SerialName("Error") val error: String = "",
)

/** Reply of `POST /api/box/beat`: server time in epoch ms. */
@Serializable
data class BeatReply(val now: Long)

/** A notice from `GET /api/box/notice`. [until] is epoch ms. */
@Serializable
data class Notice(
    val id: String,
    val until: Long,
    val file: FileEntry,
)

@Serializable
enum class NoticeState {
    @SerialName("received") RECEIVED,
    @SerialName("playing") PLAYING,
    @SerialName("ended") ENDED,
}

/** Body of `POST /api/box/notice`. */
@Serializable
data class NoticeAck(
    @SerialName("ID") val id: String,
    @SerialName("State") val state: NoticeState,
)

@Serializable
enum class Outcome {
    @SerialName("complete") COMPLETE,
    @SerialName("unknown") UNKNOWN,
    @SerialName("error") ERROR,
    @SerialName("interrupted") INTERRUPTED,
}

/** One play, `Event` in ops.go. [started] epoch ms, [played] ms actually played. */
@Serializable
data class PlayEvent(
    @SerialName("ID") val id: String,
    @SerialName("Media") val media: String,
    @SerialName("Campaign") val campaign: String = "",
    @SerialName("Version") val version: Long,
    @SerialName("Started") val started: Long,
    @SerialName("Played") val played: Long,
    @SerialName("Outcome") val outcome: Outcome,
)

/** Message pushed on `GET /api/box/ws` whenever the version or the active notice changes. */
@Serializable
data class Push(
    val version: Long = 0,
    val notice: String = "",
)

/** Error body written by `wrap` in main.go. */
@Serializable
data class ErrorBody(val error: String = "")

/** `POST /api/box/events` rejects larger batches. */
const val MAX_EVENT_BATCH = 250

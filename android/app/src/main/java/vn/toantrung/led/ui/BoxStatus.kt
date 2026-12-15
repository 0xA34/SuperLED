package vn.toantrung.led.ui

import vn.toantrung.led.protocol.SyncStatus

/** Where the content on screen comes from. */
enum class PlaySource {
    NOTICE,
    BOX_SLOT,
    UNIT_SLOT,
    FALLBACK,
}

/**
 * Everything the screens show. PlayerActivity fills it about twice a second.
 * No Android types, so [ScreenRules] runs under plain JUnit.
 */
class BoxStatus {
    var server = ""
    var deviceName = ""
    var ip = ""
    var sdk = ""
    var screenSize = ""
    var appVersion = ""

    var paired = false
    var boxId = ""
    /** Last 6-digit code from the server, "" before the first one. */
    var pairingCode = ""
    /** How long [pairingCode] has been on screen. The server keeps a code for 5 minutes. */
    var pairingCodeAgeMs = 0L
    /** Why there is no pairing code, in words; "" while pairing goes well. */
    var pairingProblem = ""

    var sync = SyncStatus.WAITING
    var syncError = ""
    /** Time since the server last answered a heartbeat, null if it has not since the app started. */
    var lastContactAgoMs: Long? = null
    /** Version of the activated manifest, null before the first activation. */
    var activeVersion: Long? = null
    /** Latest version the server delivered in this session, 0 before the first sync. */
    var receivedVersion = 0L
    /** The activated manifest has no slot and no fallback. */
    var planEmpty = true
    /** Files that cannot be played and why, "" when all is well. */
    var playProblem = ""

    /** Trusted server time, null while the Box has none. */
    var trustedNowMs: Long? = null
    var zone = DEFAULT_ZONE

    /** Number of items in the current selection, 0 = nothing playing. */
    var playingCount = 0
    /** 1-based position of the item on screen. */
    var playingIndex = 0
    var playingName = ""
    var source = PlaySource.FALLBACK
    var sourceName = ""
    var noticeUntilMs = 0L

    var freeBytes = -1L

    /** The player is the Home app, so it comes up by itself after a power cut. */
    var isHomeApp = false

    companion object {
        const val DEFAULT_ZONE = "Asia/Ho_Chi_Minh"
    }
}

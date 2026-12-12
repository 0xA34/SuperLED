package vn.toantrung.led.ui

/** The `state` string of Link.java, as an enum. */
enum class SyncState {
    WAITING,
    DOWNLOADING,
    WINDOW,
    ERROR,
    READY;

    companion object {
        @JvmStatic
        fun of(raw: String?): SyncState =
            when (raw) {
                "downloading" -> DOWNLOADING
                "window" -> WINDOW
                "error" -> ERROR
                "ready" -> READY
                else -> WAITING
            }
    }
}

/** Where the content on screen comes from. */
enum class PlaySource {
    NOTICE,
    BOX_SLOT,
    UNIT_SLOT,
    FALLBACK,
}

/**
 * Everything the screens show. PlayerActivity fills it from Link and LocalStore on every frame.
 * Plain fields keep it easy to fill from Java and let [ScreenRules] run under plain JUnit.
 */
class BoxStatus {
    @JvmField var server = ""
    @JvmField var deviceName = ""
    @JvmField var ip = ""
    @JvmField var sdk = ""
    @JvmField var screenSize = ""
    @JvmField var appVersion = ""

    @JvmField var paired = false
    @JvmField var boxId = ""
    /** Last 6-digit code from the server, "" before the first one. */
    @JvmField var pairingCode = ""
    /** How long [pairingCode] has been on screen. The server keeps a code for 5 minutes. */
    @JvmField var pairingCodeAgeMs = 0L
    /** The pairing connection failed several times in a row. */
    @JvmField var serverUnreachable = false

    @JvmField var sync = SyncState.WAITING
    @JvmField var syncError = ""
    /** Time since the server last answered a heartbeat, null if it has not since boot. */
    @JvmField var lastContactAgoMs: Long? = null
    /** Version of the activated manifest, null before the first activation. */
    @JvmField var activeVersion: Long? = null
    /** Latest version the server delivered in this session, 0 before the first sync. */
    @JvmField var receivedVersion = 0L
    /** The activated manifest has no slot and no fallback. */
    @JvmField var planEmpty = true

    /** Trusted server time, null while the Box has none. */
    @JvmField var trustedNowMs: Long? = null
    @JvmField var zone = DEFAULT_ZONE

    /** Number of items in the current selection, 0 = nothing playing. */
    @JvmField var playingCount = 0
    /** 1-based position of the item on screen. */
    @JvmField var playingIndex = 0
    @JvmField var playingName = ""
    @JvmField var source = PlaySource.FALLBACK
    @JvmField var sourceName = ""
    @JvmField var noticeUntilMs = 0L

    @JvmField var freeBytes = -1L

    companion object {
        const val DEFAULT_ZONE = "Asia/Ho_Chi_Minh"
    }
}

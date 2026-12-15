package vn.toantrung.led

import android.annotation.SuppressLint
import android.content.Context
import android.os.SystemClock
import android.util.Log
import java.io.File
import java.util.concurrent.Executors
import java.util.concurrent.TimeUnit
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.BoxApi
import vn.toantrung.led.network.BoxSocket
import vn.toantrung.led.network.DeviceApi
import vn.toantrung.led.pairing.DeviceMeta
import vn.toantrung.led.pairing.PairingFlow
import vn.toantrung.led.pairing.PairingState
import vn.toantrung.led.playback.BackgroundPlayLog
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.BeatReply
import vn.toantrung.led.protocol.ManifestSource
import vn.toantrung.led.protocol.MediaFiles
import vn.toantrung.led.protocol.Meta
import vn.toantrung.led.protocol.PlayLog
import vn.toantrung.led.protocol.SyncInfo
import vn.toantrung.led.protocol.TrustedClock
import vn.toantrung.led.storage.BoxStore
import vn.toantrung.led.storage.Credentials
import vn.toantrung.led.sync.BoxSync
import vn.toantrung.led.sync.ServerClock
import vn.toantrung.led.sync.Syncer

/**
 * Connects the data side (pairing, sync, cache, storage) to the screen: pairs the Box when it has
 * no token, then keeps it in sync until it is revoked, and starts over.
 *
 * One per process, not per activity: Android may recreate the activity or open a second one for
 * the Home key, and there must still be only one heartbeat and one database.
 *
 * [start] and [connect] are for the main thread.
 */
class BoxRuntime internal constructor(context: Context) {
    /** What a paired Box offers the player. */
    class Session(val boxId: String, val source: ManifestSource, val info: SyncInfo)

    /** [code] has been on screen since [since] (elapsedRealtime). [problem] says why there is none. */
    data class Pairing(val code: String = "", val since: Long = 0, val problem: String = "")

    private val app = context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val writer = Executors.newSingleThreadExecutor().asCoroutineDispatcher()
    private val credentials = Credentials(app)
    private val store = BoxStore(app)
    private val cache = MediaCache(File(app.filesDir, "media"))
    private val serverClock = ServerClock.of(app)
    private val playLog = BackgroundPlayLog(store, writer.executor)
    private val http =
        OkHttpClient.Builder().connectTimeout(8, TimeUnit.SECONDS).readTimeout(40, TimeUnit.SECONDS).build()
    private var job: Job? = null

    private val _session = MutableStateFlow<Session?>(null)
    private val _pairing = MutableStateFlow(Pairing())

    /** Null while the Box is not paired (or, for a moment, while its schedule is being read). */
    val session: StateFlow<Session?> = _session
    val pairing: StateFlow<Pairing> = _pairing

    val server: String get() = credentials.server
    val paired: Boolean get() = credentials.paired
    val boxId: String get() = credentials.boxId
    val clock: TrustedClock get() = serverClock
    val files: MediaFiles get() = cache
    val log: PlayLog get() = playLog

    /** Name of the file on screen and what cannot be played, for the heartbeat. Set by the activity. */
    @Volatile var playing = ""
    @Volatile var playProblem = ""

    fun freeBytes(): Long = cache.free()

    /** The same name, IP, SDK and size the admin sees when pairing. */
    fun device(): Meta = DeviceMeta.collect(app)

    /** Starts working with the saved server, if there is one. Does nothing when already running. */
    fun start() {
        if (job == null && server.isNotEmpty()) connect(server)
    }

    /** Uses the server at [url]. Moving away from another server wipes everything that came from it. */
    fun connect(url: String) {
        val old = job
        if (old != null && url == server) return
        playLog.enabled = false
        _session.value = null
        _pairing.value = Pairing()
        job =
            scope.launch {
                old?.cancel()
                http.dispatcher.cancelAll() // a blocked download would otherwise hold the join for long
                old?.join()
                credentials.setServer(url)
                serve(url)
            }
    }

    private suspend fun serve(url: String) {
        val api = BoxApi(url, http, { credentials.token })
        while (true) {
            try {
                if (!credentials.paired) {
                    // Revoked, moved to another server, or the power went out halfway through either.
                    // A schedule left behind would block the new one if its version is higher, and
                    // plays left behind would be reported under the new pairing.
                    wipe()
                    pair(api)
                }
                follow(url, api)
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Log.w(TAG, "Lỗi ngoài dự kiến, chạy lại", e)
                delay(RETRY_MS)
            }
        }
    }

    private suspend fun pair(api: BoxApi) {
        PairingFlow(api, ::device).states().collect { state ->
            when (state) {
                // The old code is used up. Keep the last problem until there is a new code, so the text does not flicker.
                PairingState.Requesting -> _pairing.value = _pairing.value.copy(code = "")
                is PairingState.Waiting -> _pairing.value = Pairing(state.code, SystemClock.elapsedRealtime())
                is PairingState.Problem -> _pairing.value = _pairing.value.copy(problem = state.message)
                is PairingState.Paired -> {
                    credentials.savePairing(state.boxId, state.token)
                    _pairing.value = Pairing()
                }
            }
        }
    }

    /** Runs the paired Box until it is revoked. */
    private suspend fun follow(url: String, api: BoxApi) {
        store.recover() // plays cut off by a power failure or a crash
        val syncer = Syncer(api, store, cache, serverClock)
        val sync =
            BoxSync(
                api = WithPlayProblem(api),
                push = BoxSocket(url, http, { credentials.token }),
                syncer = syncer,
                store = store,
                cache = cache,
                clock = serverClock,
                credentials = credentials,
                playing = { playing },
                onRevoked = {},
            )
        playLog.enabled = true
        _session.value = Session(credentials.boxId, syncer, sync)
        try {
            sync.run()
        } finally {
            playLog.enabled = false
            _session.value = null
        }
    }

    private suspend fun wipe() {
        withContext(writer) { store.clear() }
        cache.clean(emptyList())
    }

    /** Adds the player's own error to the heartbeat, next to the sync error. */
    private inner class WithPlayProblem(private val api: DeviceApi) : DeviceApi by api {
        override suspend fun beat(beat: Beat): ApiResult<BeatReply> =
            api.beat(beat.copy(error = listOf(beat.error, playProblem).filter { it.isNotEmpty() }.joinToString("; ")))
    }

    /** Stops everything. For tests; the app keeps one runtime for the life of the process. */
    internal suspend fun close() {
        job?.cancel()
        http.dispatcher.cancelAll()
        job?.join()
        withContext(writer) { store.close() }
        writer.close()
    }

    companion object {
        private const val TAG = "BoxRuntime"
        private const val RETRY_MS = 5_000L

        @SuppressLint("StaticFieldLeak") // holds the application context, which lives as long as the process
        @Volatile private var instance: BoxRuntime? = null

        fun get(context: Context): BoxRuntime =
            instance ?: synchronized(this) { instance ?: BoxRuntime(context).also { instance = it } }
    }
}

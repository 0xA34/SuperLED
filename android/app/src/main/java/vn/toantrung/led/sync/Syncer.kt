package vn.toantrung.led.sync

import kotlinx.coroutines.Job
import kotlinx.coroutines.currentCoroutineContext
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.cache.StoreResult
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.DeviceApi
import vn.toantrung.led.protocol.Config
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.ManifestSource
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.SyncStatus
import vn.toantrung.led.protocol.TrustedClock
import vn.toantrung.led.storage.BoxStore

/** Result of one [Syncer.run]. */
sealed interface SyncResult {
    /** Everything the server listed is on disk and activated. */
    data object Done : SyncResult

    /** Stopped because the download window is closed; resumes when it opens. */
    data object Window : SyncResult

    /** The server answered 401. */
    data object Revoked : SyncResult

    data class Failed(val message: String) : SyncResult
}

/**
 * One sync pass, `Link.doSync` of the pilot: fetch the manifest and the notice, download what is
 * missing, then activate. Implements [ManifestSource] for the player.
 *
 * Blocking disk I/O: construct it and call [run] from `Dispatchers.IO`.
 */
class Syncer(
    private val api: DeviceApi,
    private val store: BoxStore,
    private val cache: MediaCache,
    private val clock: TrustedClock,
) : ManifestSource {
    private val _active = MutableStateFlow(store.active())
    private val _notice = MutableStateFlow(store.notice())
    override val active: StateFlow<Manifest?> = _active
    override val notice: StateFlow<Notice?> = _notice

    private val _received = MutableStateFlow(_active.value?.version ?: 0)
    private val _status = MutableStateFlow(SyncStatus.WAITING)
    private val _error = MutableStateFlow("")

    /** Newest version the server has published for this Box (the `Received` field of the heartbeat). */
    val received: StateFlow<Long> = _received
    val status: StateFlow<SyncStatus> = _status

    /** Last failure, "" after a good pass. Sent in the heartbeat. */
    val error: StateFlow<String> = _error

    suspend fun run(): SyncResult {
        val m = when (val r = api.manifest()) {
            is ApiResult.Ok -> r.value
            else -> return failed(r)
        }
        val n = when (val r = api.notice()) {
            is ApiResult.Ok -> r.value
            else -> return failed(r)
        }
        _received.value = m.version

        if (n == null && notice.value != null) setNotice(null)
        // Keep what plays now and what is coming; everything else frees space before downloading.
        val keep = buildList {
            active.value?.let { addAll(it.files.values) }
            addAll(m.files.values)
            notice.value?.let { add(it.file) }
            n?.let { add(it.file) }
        }
        cache.clean(keep)

        // A notice that cannot be downloaded yet must not hold back a schedule that can.
        var noticeProblem: SyncResult? = null
        if (n != null && n.id != notice.value?.id) {
            store.noticeState(n.id, NoticeState.RECEIVED)
            noticeProblem = fetch(n.file, m.config)
            if (noticeProblem == SyncResult.Revoked) return noticeProblem
            if (noticeProblem == null) setNotice(n)
        }
        val current = active.value
        if (current == null || m.version > current.version) {
            for (f in m.files.values) fetch(f, m.config)?.let { return it }
            if (store.activate(m, cache)) _active.value = m
        }
        // Set the status again: downloading the schedule has replaced it.
        when (noticeProblem) {
            null -> Unit
            is SyncResult.Failed -> return failed(noticeProblem.message)
            else -> return window()
        }
        _status.value = SyncStatus.READY
        _error.value = ""
        return SyncResult.Done
    }

    /** Forgets everything in memory after the store and cache were wiped. */
    fun reset() {
        _active.value = null
        _notice.value = null
        _received.value = 0
        _status.value = SyncStatus.WAITING
        _error.value = ""
    }

    /** Downloads [f] if missing. Null when it is on disk, otherwise why the pass must stop. */
    private suspend fun fetch(f: FileEntry, config: Config): SyncResult? {
        if (cache.fileFor(f) != null) return null
        if (!DownloadWindow.isOpen(config, clock.nowMs())) return window()
        if (!cache.hasRoomFor(f)) return failed("Thiếu dung lượng")
        _status.value = SyncStatus.DOWNLOADING
        val job = currentCoroutineContext()[Job]
        val r = api.file(f.id) { input ->
            cache.store(f, input) { job?.isActive != false && DownloadWindow.isOpen(config, clock.nowMs()) }
        }
        currentCoroutineContext().ensureActive()
        return when (r) {
            is ApiResult.Ok -> when (r.value) {
                is StoreResult.Stored -> null
                StoreResult.Paused -> window()
                StoreResult.WrongSize -> failed("Sai kích thước ${f.name}")
                StoreResult.WrongSha -> failed("Sai SHA-256 ${f.name}")
                StoreResult.NoSpace -> failed("Thiếu dung lượng")
                is StoreResult.DiskError -> failed("Lỗi ghi bộ nhớ: ${r.value.message}")
            }
            else -> failed(r)
        }
    }

    /** Shows [n] (or nothing). The notice it replaces, withdrawn or superseded, is reported `ended`. */
    private fun setNotice(n: Notice?) {
        val old = _notice.value
        if (old != null && old.id != n?.id) store.noticeState(old.id, NoticeState.ENDED)
        store.setNotice(n)
        _notice.value = n
    }

    private fun window(): SyncResult {
        _status.value = SyncStatus.WINDOW
        return SyncResult.Window
    }

    private fun failed(r: ApiResult<*>): SyncResult =
        when (r) {
            is ApiResult.Revoked -> SyncResult.Revoked
            is ApiResult.Http -> failed(r.message)
            is ApiResult.Network -> failed("Mất kết nối: ${r.cause.message.orEmpty()}")
            is ApiResult.TooManyRequests -> failed("HTTP 429")
            is ApiResult.Gone -> failed("HTTP 410")
            is ApiResult.Ok -> error("not a failure")
        }

    /** Records a failure: status [SyncStatus.ERROR], [message] goes out with the next heartbeat. */
    internal fun failed(message: String): SyncResult {
        _status.value = SyncStatus.ERROR
        _error.value = message
        return SyncResult.Failed(message)
    }
}

package vn.toantrung.led.sync

import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.min
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.cancelAndJoin
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.withTimeoutOrNull
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.DeviceApi
import vn.toantrung.led.network.PushChannel
import vn.toantrung.led.network.SocketEnd
import vn.toantrung.led.protocol.Beat
import vn.toantrung.led.protocol.MAX_EVENT_BATCH
import vn.toantrung.led.protocol.SyncInfo
import vn.toantrung.led.protocol.SyncStatus
import vn.toantrung.led.storage.BoxStore
import vn.toantrung.led.storage.Credentials

/**
 * Everything a paired Box does with the server, `Link.java` of the pilot. Three loops:
 * - control: heartbeat every 15 s (sets [ServerClock]), then uploads plays and the notice ack;
 * - sync: [Syncer.run] every 15 s, sooner after a push, with backoff after a failure;
 * - push: the WebSocket, reconnected with backoff.
 *
 * The sync loop runs apart so a long download never delays the heartbeat (Offline after ~33 s).
 * An unexpected error (disk full, corrupt row) in one loop is reported in the heartbeat and that
 * loop carries on; it never stops the other two.
 * A 401 anywhere stops all three, wipes the token, the database and the media, then calls
 * [onRevoked] so the UI can go back to pairing.
 *
 * @param playing name of the file on screen (`FileEntry.name`), "" when nothing plays. Sent as
 *   `Playing` in the heartbeat; the web shows it as is.
 * @param onRevoked called once after the wipe, on the coroutine running [run] (`Dispatchers.IO`):
 *   switch to the main thread before touching views.
 */
class BoxSync(
    private val api: DeviceApi,
    private val push: PushChannel,
    private val syncer: Syncer,
    private val store: BoxStore,
    private val cache: MediaCache,
    private val clock: ServerClock,
    private val credentials: Credentials,
    private val playing: () -> String,
    private val onRevoked: () -> Unit,
) : SyncInfo {
    private val wake = Channel<Unit>(Channel.CONFLATED)
    private val _lastContactMs = MutableStateFlow<Long?>(null)

    /** Unexpected error in the control or push loop, sent with the next heartbeat the server answers. */
    @Volatile private var fault = ""

    override val received: StateFlow<Long> get() = syncer.received
    override val status: StateFlow<SyncStatus> get() = syncer.status
    override val error: StateFlow<String> get() = syncer.error
    override val lastContactMs: StateFlow<Long?> = _lastContactMs

    /** Runs until the Box is revoked or the caller cancels. Call from `Dispatchers.IO`. */
    suspend fun run() = coroutineScope {
        val revoked = CompletableDeferred<Unit>()
        val loops = listOf(
            launch { controlLoop(revoked) },
            launch { syncLoop(revoked) },
            launch { pushLoop(revoked) },
        )
        revoked.await()
        loops.forEach { it.cancelAndJoin() }
        credentials.forgetPairing()
        store.clear()
        cache.clean(emptyList())
        syncer.reset()
        _lastContactMs.value = null
        onRevoked()
    }

    private suspend fun controlLoop(revoked: CompletableDeferred<Unit>) {
        while (true) {
            if (!guarded(true, { fault = it }) { tick() }) {
                revoked.complete(Unit)
                return
            }
            delay(BEAT_MS)
        }
    }

    /** One heartbeat, then pending plays and notice acks. False when revoked. */
    internal suspend fun tick(): Boolean {
        val sentFault = fault
        val beat = Beat(
            active = syncer.active.value?.version ?: 0,
            received = syncer.received.value,
            free = cache.free(),
            playing = playing(),
            state = syncer.status.value.wire,
            error = listOf(syncer.error.value, sentFault).filter { it.isNotEmpty() }.joinToString("; "),
        )
        when (val r = api.beat(beat)) {
            is ApiResult.Ok -> {
                clock.sync(r.value.now)
                _lastContactMs.value = r.value.now
                if (fault == sentFault) fault = "" // delivered, unless a newer one came meanwhile
            }
            is ApiResult.Revoked -> return false
            else -> return true // offline: keep playing what is on disk, try again next beat
        }
        while (true) {
            val batch = store.pendingPlays()
            if (batch.isEmpty()) break
            when (api.sendEvents(batch)) {
                is ApiResult.Ok -> store.confirm(batch)
                is ApiResult.Revoked -> return false
                else -> return true
            }
            if (batch.size < MAX_EVENT_BATCH) break
        }
        for (ack in store.pendingAcks()) {
            when (api.ackNotice(ack)) {
                is ApiResult.Ok -> store.ackSent(ack)
                is ApiResult.Revoked -> return false
                else -> return true
            }
        }
        return true
    }

    private suspend fun syncLoop(revoked: CompletableDeferred<Unit>) {
        var failures = 0
        while (true) {
            val wait = when (guarded<SyncResult>(SyncResult.Failed(""), { syncer.failed(it) }) { syncer.run() }) {
                SyncResult.Revoked -> {
                    revoked.complete(Unit)
                    return
                }
                is SyncResult.Failed -> {
                    failures = min(failures + 1, MAX_SHIFT)
                    SYNC_RETRY_MS shl failures
                }
                else -> {
                    failures = 0
                    SYNC_MS
                }
            }
            withTimeoutOrNull(wait) { wake.receive() }
        }
    }

    private suspend fun pushLoop(revoked: CompletableDeferred<Unit>) {
        var failures = 0
        while (true) {
            val end = guarded(SocketEnd.Closed(opened = false), { fault = it }) { push.listen { wake.trySend(Unit) } }
            if (end is SocketEnd.Revoked) {
                revoked.complete(Unit)
                return
            }
            failures = if ((end as SocketEnd.Closed).opened) 1 else min(failures + 1, MAX_SHIFT)
            delay(SOCKET_RETRY_MS shl failures)
        }
    }

    /** Runs [block]; an unexpected error is passed to [report] in words and [fallback] is returned. */
    private suspend fun <T> guarded(fallback: T, report: (String) -> Unit, block: suspend () -> T): T =
        try {
            block()
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            report("Lỗi: ${e.javaClass.simpleName}: ${e.message.orEmpty()}")
            fallback
        }

    companion object {
        const val BEAT_MS = 15_000L
        const val SYNC_MS = 15_000L

        /** Backoff doubles from these up to 32 times the base, as in the pilot (2–32 s and 4–64 s). */
        const val SYNC_RETRY_MS = 1_000L
        const val SOCKET_RETRY_MS = 2_000L
        private const val MAX_SHIFT = 5
    }
}

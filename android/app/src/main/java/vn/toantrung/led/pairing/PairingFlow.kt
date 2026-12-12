package vn.toantrung.led.pairing

import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flow
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.PairingApi
import vn.toantrung.led.protocol.Meta

/** What the pairing screen shows. */
sealed interface PairingState {
    /** Asking the server for a code. */
    data object Requesting : PairingState

    /** Show [code] big on screen; [expiresAt] is server epoch ms (for a countdown only). */
    data class Waiting(val code: String, val expiresAt: Long) : PairingState

    /** Something failed; the flow retries by itself. Keep the last code visible if any. */
    data class Problem(val message: String) : PairingState

    /** Approved by an admin. Store [token] and [boxId], then stop collecting. */
    data class Paired(val boxId: String, val token: String) : PairingState
}

/**
 * Pairing over `POST /api/pair/start` and `POST /api/pair/poll` (server/devices.go).
 *
 * The code lives 5 minutes and is single use. Expiry is decided by the server (410 on poll),
 * never by the Box clock, which may be wrong before the first heartbeat.
 */
class PairingFlow(
    private val api: PairingApi,
    private val meta: () -> Meta,
    private val pollMs: Long = 2_000,
    private val retryMs: Long = 5_000,
    private val rateLimitMs: Long = 60_000,
) {
    /** Runs until paired. Cancel the collector to stop (e.g. the user changes the server). */
    fun states(): Flow<PairingState> = flow {
        while (true) {
            emit(PairingState.Requesting)
            val ticket =
                when (val start = api.pairStart(meta())) {
                    is ApiResult.Ok -> start.value
                    is ApiResult.TooManyRequests -> {
                        emit(PairingState.Problem("Máy chủ đang giới hạn lượt ghép, thử lại sau 1 phút."))
                        delay(rateLimitMs)
                        continue
                    }
                    else -> {
                        emit(PairingState.Problem(describe(start)))
                        delay(retryMs)
                        continue
                    }
                }
            emit(PairingState.Waiting(ticket.code, ticket.expires))

            while (true) {
                delay(pollMs)
                when (val poll = api.pairPoll(ticket)) {
                    is ApiResult.Ok -> {
                        val id = poll.value.id
                        val token = poll.value.token
                        if (!id.isNullOrEmpty() && !token.isNullOrEmpty()) {
                            emit(PairingState.Paired(id, token))
                            return@flow
                        }
                    }
                    // Code used or expired: get a new one.
                    is ApiResult.Gone -> break
                    is ApiResult.TooManyRequests -> delay(rateLimitMs)
                    // Network blips: keep the same code on screen and keep polling.
                    else -> Unit
                }
            }
        }
    }

    private fun describe(r: ApiResult<*>): String =
        when (r) {
            is ApiResult.Http -> r.message
            is ApiResult.Network -> "Không kết nối được máy chủ."
            else -> "Không ghép được, đang thử lại."
        }
}

package vn.toantrung.led.pairing

import java.io.IOException
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.toList
import kotlinx.coroutines.test.runTest
import org.junit.Assert.assertEquals
import org.junit.Test
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.PairingApi
import vn.toantrung.led.protocol.Meta
import vn.toantrung.led.protocol.PairPollReply
import vn.toantrung.led.protocol.PairTicket

@OptIn(ExperimentalCoroutinesApi::class)
class PairingFlowTest {
    /** Replies are consumed in order; each list must hold enough answers for the scenario. */
    private class ScriptedApi(
        starts: List<ApiResult<PairTicket>>,
        polls: List<ApiResult<PairPollReply>>,
    ) : PairingApi {
        private val starts = ArrayDeque(starts)
        private val polls = ArrayDeque(polls)
        var startCalls = 0
        val polledCodes = mutableListOf<String>()

        override suspend fun pairStart(meta: Meta): ApiResult<PairTicket> {
            startCalls++
            return starts.removeFirst()
        }

        override suspend fun pairPoll(ticket: PairTicket): ApiResult<PairPollReply> {
            polledCodes += ticket.code
            return polls.removeFirst()
        }
    }

    private val pending = ApiResult.Ok(PairPollReply(pending = true))
    private val approved = ApiResult.Ok(PairPollReply(id = "box-1", token = "tok"))

    private fun ticket(code: String) = ApiResult.Ok(PairTicket(code, "proof-$code", 300_000))

    private fun flow(api: PairingApi) = PairingFlow(api, { Meta("Box") })

    @Test
    fun showsCodeThenPairs() = runTest {
        val api = ScriptedApi(listOf(ticket("111111")), listOf(pending, pending, approved))
        val states = flow(api).states().toList()
        assertEquals(
            listOf(
                PairingState.Requesting,
                PairingState.Waiting("111111", 300_000),
                PairingState.Paired("box-1", "tok"),
            ),
            states,
        )
        assertEquals(listOf("111111", "111111", "111111"), api.polledCodes)
        assertEquals("polls every 2 s", 6_000L, testScheduler.currentTime)
    }

    @Test
    fun expiredCodeGetsNewOne() = runTest {
        val api =
            ScriptedApi(
                listOf(ticket("111111"), ticket("222222")),
                listOf(pending, ApiResult.Gone, approved),
            )
        val states = flow(api).states().toList()
        assertEquals(PairingState.Waiting("222222", 300_000), states[3])
        assertEquals(PairingState.Paired("box-1", "tok"), states.last())
        assertEquals(2, api.startCalls)
    }

    @Test
    fun networkBlipKeepsSameCode() = runTest {
        val api =
            ScriptedApi(
                listOf(ticket("111111")),
                listOf(ApiResult.Network(IOException("wifi")), approved),
            )
        val states = flow(api).states().toList()
        assertEquals(1, api.startCalls)
        assertEquals(PairingState.Paired("box-1", "tok"), states.last())
    }

    @Test
    fun serverDownRetriesStartAfterDelay() = runTest {
        val api =
            ScriptedApi(
                listOf(ApiResult.Network(IOException("refused")), ticket("333333")),
                listOf(approved),
            )
        val states = flow(api).states().toList()
        assertEquals(PairingState.Problem("Không kết nối được máy chủ."), states[1])
        assertEquals(PairingState.Waiting("333333", 300_000), states[3])
        assertEquals("5 s retry + 2 s poll", 7_000L, testScheduler.currentTime)
    }

    @Test
    fun rateLimitedStartWaitsOneMinute() = runTest {
        val api = ScriptedApi(listOf(ApiResult.TooManyRequests, ticket("444444")), listOf(approved))
        flow(api).states().toList()
        assertEquals(62_000L, testScheduler.currentTime)
    }

    @Test
    fun serverMessageIsShown() = runTest {
        val api =
            ScriptedApi(
                listOf(ApiResult.Http(400, "Thông tin nhận diện Box không hợp lệ."), ticket("555555")),
                listOf(approved),
            )
        val states = flow(api).states().toList()
        assertEquals(PairingState.Problem("Thông tin nhận diện Box không hợp lệ."), states[1])
    }
}

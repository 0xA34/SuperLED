package vn.toantrung.led.sync

import android.content.Context
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class ServerClockTest {
    private var boot = 1
    private var elapsed = 0L
    private var wall = 0L
    private lateinit var clock: ServerClock

    @Before
    fun setUp() {
        val prefs = RuntimeEnvironment.getApplication().getSharedPreferences("led", Context.MODE_PRIVATE)
        prefs.edit().clear().commit()
        clock = ServerClock(prefs, bootCount = { boot }, elapsed = { elapsed }, wall = { wall })
    }

    @Test
    fun noHeartbeatYetMeansNoTime() {
        wall = 1_700_000_000_000
        assertNull(clock.nowMs())
    }

    @Test
    fun sameBootFollowsServerNotDeviceClock() {
        elapsed = 10_000
        wall = 5_000 // device clock far off
        clock.sync(1_700_000_000_000)
        elapsed += 60_000
        wall = 999
        assertEquals(1_700_000_060_000, clock.nowMs())
    }

    @Test
    fun afterRebootTrustsADeviceClockThatAgreedWithServer() {
        wall = 1_700_000_000_500
        clock.sync(1_700_000_000_000)
        boot = 2
        elapsed = 0
        wall = 1_700_000_100_000
        assertEquals(1_700_000_100_000, clock.nowMs())
    }

    @Test
    fun afterRebootRejectsADeviceClockThatWentBack() {
        wall = 1_700_000_000_000
        clock.sync(1_700_000_000_000)
        boot = 2
        wall = 1_700_000_000_000 - 3_600_000
        assertNull(clock.nowMs())
    }

    @Test
    fun afterRebootRejectsADeviceClockThatWasWrongAtSync() {
        wall = 1_700_000_000_000 + 3_600_000
        clock.sync(1_700_000_000_000)
        boot = 2
        assertNull(clock.nowMs())
    }
}

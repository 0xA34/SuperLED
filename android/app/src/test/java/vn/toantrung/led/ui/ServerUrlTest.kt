package vn.toantrung.led.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class ServerUrlTest {
    @Test
    fun trimsSpacesAndSlashes() {
        assertEquals("https://led.congty.vn", ServerUrl.clean("  https://led.congty.vn// ", allowHttp = false))
        assertEquals("http://192.168.1.20:8879", ServerUrl.clean("http://192.168.1.20:8879/", allowHttp = true))
    }

    @Test
    fun releaseBuildRefusesPlainHttp() {
        assertNull(ServerUrl.clean("http://192.168.1.20:8879", allowHttp = false))
    }

    @Test
    fun refusesWhatIsNotAServerAddress() {
        for (bad in listOf("", "192.168.1.20:8879", "http://", "ftp://a.vn", "https://u:p@a.vn", "https://a.vn?x=1", "https://a.vn#x", "http://a b")) {
            assertNull(bad, ServerUrl.clean(bad, allowHttp = true))
        }
    }
}

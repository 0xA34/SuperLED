package vn.toantrung.led.storage

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class CredentialsTest {
    private lateinit var c: Credentials

    @Before
    fun setUp() {
        c = Credentials(RuntimeEnvironment.getApplication())
    }

    @Test
    fun firstServerIsNotAMove() {
        assertFalse(c.setServer("http://10.0.0.2:8879/"))
        assertEquals("http://10.0.0.2:8879", c.server)
    }

    @Test
    fun pairingSurvivesSameServer() {
        c.setServer("http://a")
        c.savePairing("box-1", "tok")
        assertFalse(c.setServer("http://a/"))
        assertTrue(c.paired)
        assertEquals("box-1", c.boxId)
    }

    @Test
    fun movingServerDropsPairing() {
        c.setServer("http://a")
        c.savePairing("box-1", "tok")
        assertTrue(c.setServer("http://b"))
        assertFalse(c.paired)
        assertEquals("", c.boxId)
        assertEquals("http://b", c.server)
    }

    @Test
    fun revokeKeepsServer() {
        c.setServer("http://a")
        c.savePairing("box-1", "tok")
        c.forgetPairing()
        assertFalse(c.paired)
        assertEquals("http://a", c.server)
    }
}

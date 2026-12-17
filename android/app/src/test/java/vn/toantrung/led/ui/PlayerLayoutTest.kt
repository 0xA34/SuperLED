package vn.toantrung.led.ui

import android.app.Activity
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.LooperMode
import org.robolectric.Shadows.shadowOf
import vn.toantrung.led.R
import java.time.Duration

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28], qualifiers = "mdpi")
@LooperMode(LooperMode.Mode.PAUSED)
class PlayerLayoutTest {
    private lateinit var root: FrameLayout
    private lateinit var screens: PlayerScreens

    @Before
    fun start() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        root = FrameLayout(activity)
        activity.setContentView(root)
        screens = PlayerScreens(activity, root, object : PlayerScreens.Actions {
            override fun openTools() = Unit
            override fun submitServer(url: String) = Unit
        })
    }

    private fun measure(w: Int, h: Int) {
        repeat(3) {
            root.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY),
                View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY))
            root.layout(0, 0, w, h)
        }
    }

    @Test
    fun resizingKeepsMarginsAndRemoteKeys() {
        val s = BoxStatus().apply { pairingCode = "012345" }
        for ((w, h) in listOf(1920 to 1080, 1280 to 720, 3840 to 2160, 1080 to 1920, 1920 to 360, 360 to 640)) {
            s.paired = false
            screens.render(s)
            measure(w, h)
            for (id in listOf(R.id.pairing_root, R.id.idle_root)) {
                val screen = root.findViewById<View>(id)
                assertFalse(screen.isFocusable)
                assertTrue(screen.paddingLeft >= w / 20)
                assertTrue(screen.paddingBottom >= h / 20)
            }
            val code = root.findViewById<TextView>(R.id.pairing_code)
            assertEquals("012 345", code.text.toString())
            assertTrue(code.width > 0 && code.height > 0)
            s.paired = true
            screens.render(s)
            screens.showInfo()
            measure(w, h)
            val panel = root.findViewById<View>(R.id.info_panel)
            assertTrue(panel.right <= w - w / 20)
            assertTrue(panel.bottom <= h - h / 20)
            assertTrue(root.findViewById<View>(R.id.info_text).height > 0)
            screens.hideInfo()
        }
    }

    @Test
    fun rotatingToLandscapeRetainsBrandingAndPairingDetails() {
        val sample = BoxStatus().apply {
            pairingCode = "012345"
            deviceName = "Box hội trường"
            server = "https://led.example.org"
        }
        for ((w, h) in listOf(360 to 640, 640 to 360, 1920 to 360, 360 to 640)) {
            screens.render(sample)
            measure(w, h)
            assertTrue(root.findViewById<View>(R.id.pair_brand).isShown)
            if (w > h) {
                assertEquals(android.widget.LinearLayout.HORIZONTAL,
                    root.findViewById<android.widget.LinearLayout>(R.id.pairing_columns).orientation)
            }
            assertTrue(root.findViewById<View>(R.id.pairing_details).isShown)
            assertEquals("012 345", root.findViewById<TextView>(R.id.pairing_code).text.toString())
            sample.paired = true
            screens.render(sample)
            measure(w, h)
            assertTrue(root.findViewById<View>(R.id.idle_logo).isShown)
            assertTrue(root.findViewById<View>(R.id.idle_brand).isShown)
            screens.showSetup("", true)
            measure(w, h)
            assertTrue(root.findViewById<View>(R.id.setup_brand).isShown)
            assertTrue(root.findViewById<View>(R.id.setup_connect).isShown)
            screens.hideSetup()
            sample.paired = false
        }
    }

    @Test
    fun autoHideRestoresPairingWithoutExposingVideo() {
        screens.render(BoxStatus())
        screens.showInfo()
        val looper = shadowOf(android.os.Looper.getMainLooper())
        looper.idleFor(Duration.ofMillis(PlayerScreens.INFO_VISIBLE_MS - 1))
        assertTrue(screens.isInfoVisible)
        looper.idleFor(Duration.ofMillis(1))
        assertFalse(screens.isInfoVisible)
        assertEquals(1f, root.findViewById<View>(R.id.pairing_content).alpha, 0f)
        assertEquals(1f, root.findViewById<View>(R.id.pairing_root).alpha, 0f)
    }
}

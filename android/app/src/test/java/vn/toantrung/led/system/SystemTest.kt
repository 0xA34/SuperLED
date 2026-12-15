package vn.toantrung.led.system

import android.app.Activity
import android.app.Application
import android.content.ComponentName
import android.content.Intent
import android.content.IntentFilter
import android.provider.Settings
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import vn.toantrung.led.PlayerActivity

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28, 34])
class SystemTest {
    private val app: Application = RuntimeEnvironment.getApplication()
    private val boot = Intent(Intent.ACTION_BOOT_COMPLETED)

    /** Another launcher is the Box's Home app. */
    private fun useOtherHome() {
        val player = ComponentName(app, PlayerActivity::class.java)
        val other = ComponentName("com.box.launcher", "com.box.launcher.Home")
        val filter = IntentFilter(Intent.ACTION_MAIN).apply { addCategory(Intent.CATEGORY_HOME); addCategory(Intent.CATEGORY_DEFAULT) }
        val pm = shadowOf(app.packageManager)
        pm.clearIntentFilterForActivity(player)
        pm.addActivityIfNotPresent(other)
        pm.addIntentFilterForActivity(other, filter)
    }

    @Test
    fun opensThePlayerAfterBoot() {
        useOtherHome()
        assertFalse(HomeApp.isDefault(app))
        BootReceiver().onReceive(app, boot)
        val started = shadowOf(app).nextStartedActivity
        assertEquals(PlayerActivity::class.java.name, started.component?.className)
        assertTrue(started.flags and Intent.FLAG_ACTIVITY_NEW_TASK != 0)
    }

    @Test
    fun homeAppIsNotStartedTwice() {
        assertTrue("the manifest offers the player as a Home app", HomeApp.isDefault(app))
        BootReceiver().onReceive(app, boot)
        assertNull(shadowOf(app).nextStartedActivity)
    }

    @Test
    fun otherBroadcastsAreIgnored() {
        useOtherHome()
        BootReceiver().onReceive(app, Intent(Intent.ACTION_MY_PACKAGE_REPLACED))
        assertNull(shadowOf(app).nextStartedActivity)
    }

    @Test
    fun choosingHomeOpensTheSystemScreen() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        assertTrue(HomeApp.choose(activity))
        assertEquals(Settings.ACTION_HOME_SETTINGS, shadowOf(activity).nextStartedActivity.action)
    }
}

package vn.toantrung.led.system

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import vn.toantrung.led.PlayerActivity

/**
 * Opens the player after boot on a Box where it is not the Home app. Works on Android 9; later
 * versions ignore the request unless the app may draw over other apps, see [HomeApp].
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        // As the Home app the system has already started it: a second start would only open it twice.
        if (intent.action != Intent.ACTION_BOOT_COMPLETED || HomeApp.isDefault(context)) return
        try {
            context.startActivity(Intent(context, PlayerActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: RuntimeException) {
            Log.w("BootReceiver", "Không tự mở được sau khi khởi động", e)
        }
    }
}

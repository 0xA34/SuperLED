package vn.toantrung.led.system

import android.app.Activity
import android.app.role.RoleManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings

/**
 * The player as the Box's Home app. Android starts the Home app by itself after boot and when the
 * Home key is pressed; from Android 10 on this is the only way to come up without a tap, because
 * a [BootReceiver] may no longer open a screen from the background.
 */
object HomeApp {
    fun isDefault(context: Context): Boolean {
        val home = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
        val chosen = context.packageManager.resolveActivity(home, PackageManager.MATCH_DEFAULT_ONLY)
        return chosen?.activityInfo?.packageName == context.packageName
    }

    /**
     * Opens the system screen where the user picks the Home app. Boxes differ in which of these
     * they have, so each is tried in turn. False when there is none.
     */
    fun choose(activity: Activity): Boolean =
        candidates(activity).any { intent ->
            try {
                // The role dialog answers only to startActivityForResult; the result itself is not needed.
                @Suppress("DEPRECATION") activity.startActivityForResult(intent, 0)
                true
            } catch (e: ActivityNotFoundException) {
                false
            } catch (e: SecurityException) {
                false
            }
        }

    private fun candidates(context: Context): List<Intent> = buildList {
        add(Intent(Settings.ACTION_HOME_SETTINGS))
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            context.getSystemService(RoleManager::class.java)
                ?.takeIf { it.isRoleAvailable(RoleManager.ROLE_HOME) }
                ?.let { add(it.createRequestRoleIntent(RoleManager.ROLE_HOME)) }
        }
        add(Intent(Settings.ACTION_MANAGE_DEFAULT_APPS_SETTINGS))
        add(Intent(Settings.ACTION_SETTINGS))
    }
}

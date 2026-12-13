package vn.toantrung.led.storage

import android.annotation.SuppressLint
import android.content.Context

/**
 * Server address, Box id and device token.
 *
 * Kept in the pilot's SharedPreferences file (`led`: `url`, `box`, `token`) so a Box updated
 * from the pilot stays paired. Writes use commit(): the token must survive a power cut.
 */
@SuppressLint("ApplySharedPref")
class Credentials(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    val server: String get() = prefs.getString(URL, "").orEmpty()
    val boxId: String get() = prefs.getString(BOX, "").orEmpty()
    val token: String get() = prefs.getString(TOKEN, "").orEmpty()
    val paired: Boolean get() = token.isNotEmpty()

    fun savePairing(boxId: String, token: String) {
        prefs.edit().putString(BOX, boxId).putString(TOKEN, token).commit()
    }

    /** After a 401 on `/api/box/...`: back to pairing, the address stays. */
    fun forgetPairing() {
        prefs.edit().remove(BOX).remove(TOKEN).commit()
    }

    /**
     * Saves the server address. Moving to a different server drops the pairing too, and returns
     * true so the caller also wipes [BoxStore] and the media cache (they belong to the old server).
     */
    fun setServer(url: String): Boolean {
        val clean = url.trim().trimEnd('/')
        val old = server
        if (clean == old) return false
        prefs.edit().clear().putString(URL, clean).commit()
        return old.isNotEmpty()
    }

    private companion object {
        const val PREFS = "led"
        const val URL = "url"
        const val BOX = "box"
        const val TOKEN = "token"
    }
}

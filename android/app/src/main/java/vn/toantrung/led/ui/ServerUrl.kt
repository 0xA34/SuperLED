package vn.toantrung.led.ui

import java.net.URI
import java.net.URISyntaxException

/** The server address as typed on the Box. */
object ServerUrl {
    /**
     * [typed] without spaces and trailing slashes, or null when it is not a usable address.
     * Plain HTTP is for the pilot on a LAN only; the release build insists on HTTPS.
     */
    fun clean(typed: String, allowHttp: Boolean): String? {
        val url = typed.trim().trimEnd('/')
        val uri =
            try {
                URI(url)
            } catch (e: URISyntaxException) {
                return null
            }
        val scheme = uri.scheme?.lowercase()
        val usable =
            (scheme == "https" || scheme == "http" && allowHttp) &&
                !uri.host.isNullOrEmpty() &&
                uri.userInfo == null &&
                uri.query == null &&
                uri.fragment == null
        return if (usable) url else null
    }
}

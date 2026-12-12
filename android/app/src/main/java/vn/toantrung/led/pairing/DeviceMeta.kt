package vn.toantrung.led.pairing

import android.content.Context
import android.os.Build
import android.provider.Settings
import java.net.Inet4Address
import java.net.NetworkInterface
import vn.toantrung.led.protocol.Meta

/** Identity shown to the admin when pairing: name, IP, SDK, hardware id and screen size. */
object DeviceMeta {
    fun collect(context: Context): Meta {
        val d = context.resources.displayMetrics
        return Meta(
            name = "${Build.MANUFACTURER} ${Build.MODEL}".take(150),
            ip = ipv4(),
            sdk = Build.VERSION.SDK_INT.toString(),
            hardware =
                Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID).orEmpty(),
            size = "${d.widthPixels}×${d.heightPixels}",
        )
    }

    /** First non-loopback IPv4 address, or empty. */
    private fun ipv4(): String =
        runCatching {
                NetworkInterface.getNetworkInterfaces()
                    .toList()
                    .filter { it.isUp && !it.isLoopback }
                    .flatMap { it.inetAddresses.toList() }
                    .firstOrNull { it is Inet4Address }
                    ?.hostAddress
            }
            .getOrNull()
            .orEmpty()
}

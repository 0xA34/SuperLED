package vn.toantrung.led.sync

import java.time.OffsetDateTime
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import vn.toantrung.led.protocol.Config

class DownloadWindowTest {
    private fun at(hour: Int, minute: Int = 0) = (hour * 60L + minute) * 60_000L // UTC on 1970-01-01

    private fun utc(from: String, to: String) = Config(zone = "UTC", from = from, to = to)

    @Test
    fun noWindowIsAlwaysOpenEvenWithoutClock() {
        assertTrue(DownloadWindow.isOpen(Config(), null))
        assertTrue(DownloadWindow.isOpen(utc("01:00", ""), at(12)))
    }

    @Test
    fun sameDayWindowIncludesStartExcludesEnd() {
        val c = utc("01:00", "05:00")
        assertTrue(DownloadWindow.isOpen(c, at(1)))
        assertTrue(DownloadWindow.isOpen(c, at(4, 59)))
        assertFalse(DownloadWindow.isOpen(c, at(5)))
        assertFalse(DownloadWindow.isOpen(c, at(0, 59)))
    }

    @Test
    fun windowAcrossMidnight() {
        val c = utc("22:00", "05:00")
        assertTrue(DownloadWindow.isOpen(c, at(23)))
        assertTrue(DownloadWindow.isOpen(c, at(2)))
        assertFalse(DownloadWindow.isOpen(c, at(12)))
    }

    @Test
    fun usesTheUnitZone() {
        // 20:00 UTC is 04:00 next day in Ho Chi Minh City, which was UTC+8 in 1970.
        val c = Config(zone = "Asia/Ho_Chi_Minh", from = "01:00", to = "05:00")
        assertTrue(DownloadWindow.isOpen(c, at(20)))
        assertFalse(DownloadWindow.isOpen(c, at(2)))
    }

    @Test
    fun windowAcrossMidnightExcludesEnd() {
        // A real date: in 1970 Ho Chi Minh City was UTC+8, not +7.
        val c = Config(zone = "Asia/Ho_Chi_Minh", from = "22:00", to = "02:00")
        fun local(t: String) = OffsetDateTime.parse("${t}+07:00").toInstant().toEpochMilli()
        assertTrue(DownloadWindow.isOpen(c, local("2026-12-07T22:00:00")))
        assertTrue(DownloadWindow.isOpen(c, local("2026-12-08T01:59:00")))
        assertFalse(DownloadWindow.isOpen(c, local("2026-12-08T02:00:00")))
    }

    @Test
    fun windowWithoutTrustedTimeWaits() {
        assertFalse(DownloadWindow.isOpen(utc("01:00", "05:00"), null))
    }

    @Test
    fun unreadableWindowDoesNotBlockDownloads() {
        assertTrue(DownloadWindow.isOpen(utc("1h", "05:00"), at(12)))
    }
}

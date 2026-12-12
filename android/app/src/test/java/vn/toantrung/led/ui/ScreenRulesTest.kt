package vn.toantrung.led.ui

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ScreenRulesTest {
    private fun paired(block: BoxStatus.() -> Unit = {}) =
        BoxStatus().apply {
            paired = true
            trustedNowMs = 1_700_000_000_000
            block()
        }

    @Test
    fun unpairedBoxShowsPairingEvenWithContent() {
        val s = BoxStatus().apply { playingCount = 2 }
        assertEquals(Screen.PAIRING, ScreenRules.screen(s))
    }

    @Test
    fun pairedBoxPlaysWhenSomethingIsSelected() {
        assertEquals(Screen.PLAYING, ScreenRules.screen(paired { playingCount = 1 }))
        assertEquals(Screen.IDLE, ScreenRules.screen(paired()))
    }

    @Test
    fun noTrustedClockComesFirst() {
        val s = paired { trustedNowMs = null; activeVersion = 3; planEmpty = false }
        assertEquals(IdleReason.NO_CLOCK, ScreenRules.idleReason(s))
    }

    @Test
    fun nothingActivatedYetFollowsTheSyncState() {
        assertEquals(IdleReason.LOADING, ScreenRules.idleReason(paired()))
        assertEquals(IdleReason.DOWNLOADING, ScreenRules.idleReason(paired { sync = SyncState.DOWNLOADING }))
        assertEquals(IdleReason.WINDOW, ScreenRules.idleReason(paired { sync = SyncState.WINDOW }))
        assertEquals(IdleReason.ERROR, ScreenRules.idleReason(paired { sync = SyncState.ERROR }))
    }

    @Test
    fun versionZeroMeansNothingPublished() {
        // The server answers Version 0 with an empty plan until the first publication.
        val s = paired { activeVersion = 0; sync = SyncState.READY }
        assertEquals(IdleReason.NO_SCHEDULE, ScreenRules.idleReason(s))
    }

    @Test
    fun publishedButEmptyForThisBox() {
        // A later publication removed every slot for this Box and has no fallback.
        val s = paired { activeVersion = 14; planEmpty = true; sync = SyncState.READY }
        assertEquals(IdleReason.EMPTY_SCHEDULE, ScreenRules.idleReason(s))
    }

    @Test
    fun scheduleWithoutActiveSlotOrFallback() {
        val s = paired { activeVersion = 4; planEmpty = false; sync = SyncState.READY }
        assertEquals(IdleReason.NOTHING_NOW, ScreenRules.idleReason(s))
    }

    @Test
    fun newerVersionDownloadingIsShownInsteadOfNoSchedule() {
        val s = paired { activeVersion = 0; receivedVersion = 5; sync = SyncState.DOWNLOADING }
        assertEquals(IdleReason.DOWNLOADING, ScreenRules.idleReason(s))
    }

    @Test
    fun syncErrorWithCurrentScheduleKeepsTheScheduleReason() {
        // Network down while the active version is current: nothing new to report.
        val s = paired { activeVersion = 4; receivedVersion = 4; planEmpty = false; sync = SyncState.ERROR }
        assertEquals(IdleReason.NOTHING_NOW, ScreenRules.idleReason(s))
    }

    @Test
    fun codeIsShownForFiveMinutesOnly() {
        val s = BoxStatus().apply { pairingCode = "123456" }
        assertTrue(ScreenRules.showCode(s))
        assertEquals("5:00", ScreenRules.minutesSeconds(ScreenRules.codeRemainingMs(s)))
        s.pairingCodeAgeMs = 4 * 60_000L + 28_000
        assertEquals("0:32", ScreenRules.minutesSeconds(ScreenRules.codeRemainingMs(s)))
        s.pairingCodeAgeMs = ScreenRules.PAIR_CODE_LIFETIME_MS
        assertFalse(ScreenRules.showCode(s))
    }

    @Test
    fun codeIsHiddenWhenServerIsUnreachableOrMalformed() {
        assertFalse(ScreenRules.showCode(BoxStatus().apply { pairingCode = "123456"; serverUnreachable = true }))
        assertFalse(ScreenRules.showCode(BoxStatus().apply { pairingCode = "12345" }))
        assertFalse(ScreenRules.showCode(BoxStatus().apply { pairingCode = "12a456" }))
    }

    @Test
    fun codeIsGroupedByThree() {
        assertEquals("042 917", ScreenRules.groupCode("042917"))
        assertEquals("", ScreenRules.groupCode(""))
    }

    @Test
    fun onlineMeansARecentHeartbeat() {
        assertFalse(ScreenRules.online(BoxStatus()))
        assertTrue(ScreenRules.online(BoxStatus().apply { lastContactAgoMs = 15_000 }))
        assertFalse(ScreenRules.online(BoxStatus().apply { lastContactAgoMs = 45_000 }))
    }

    @Test
    fun agoBuckets() {
        assertEquals(AgoUnit.NOW to 0L, ScreenRules.ago(3_000))
        assertEquals(AgoUnit.SECONDS to 12L, ScreenRules.ago(12_400))
        assertEquals(AgoUnit.MINUTES to 5L, ScreenRules.ago(5 * 60_000L + 1))
        assertEquals(AgoUnit.HOURS to 2L, ScreenRules.ago(2 * 3_600_000L))
        assertEquals(AgoUnit.DAYS to 3L, ScreenRules.ago(3 * 86_400_000L))
    }

    @Test
    fun bytesUseVietnameseDecimalComma() {
        assertEquals("512 B", ScreenRules.bytes(512))
        assertEquals("1,5 KB", ScreenRules.bytes(1536))
        assertEquals("1,2 GB", ScreenRules.bytes(1_288_490_189))
        assertEquals("200 MB", ScreenRules.bytes(200L * 1024 * 1024))
        assertEquals("?", ScreenRules.bytes(-1))
    }

    @Test
    fun syncStateParsesLinkStrings() {
        assertEquals(SyncState.DOWNLOADING, SyncState.of("downloading"))
        assertEquals(SyncState.READY, SyncState.of("ready"))
        assertEquals(SyncState.WAITING, SyncState.of("waiting"))
        assertEquals(SyncState.WAITING, SyncState.of(null))
    }
}

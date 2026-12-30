package vn.toantrung.led.sync

import java.io.File
import java.io.IOException
import java.io.InputStream
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.SQLiteMode
import vn.toantrung.led.cache.MediaCache
import vn.toantrung.led.network.ApiResult
import vn.toantrung.led.network.DeviceApi
import vn.toantrung.led.protocol.FakeClock
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.SyncStatus
import vn.toantrung.led.storage.BoxStore
import vn.toantrung.led.protocol.Config as BoxConfig

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
@SQLiteMode(SQLiteMode.Mode.NATIVE)
class SyncerTest {
    @get:Rule
    val tmp = TemporaryFolder()

    private val api = FakeDeviceApi()
    private val clock = FakeClock(at(12))
    private var free = Long.MAX_VALUE
    private lateinit var store: BoxStore
    private lateinit var cache: MediaCache

    private fun at(hour: Int) = hour * 3_600_000L // UTC on 1970-01-01

    private fun syncer() = Syncer(api, store, cache, clock)

    private fun manifest(version: Long, vararg ids: String, config: BoxConfig = BoxConfig()) =
        Manifest(version = version, config = config, files = ids.associateWith { api.serve(it, "body of $it".toByteArray()) })

    @Before
    fun setUp() {
        val context = RuntimeEnvironment.getApplication()
        context.deleteDatabase(BoxStore.DB_NAME)
        store = BoxStore(context)
        cache = MediaCache(tmp.newFolder("media"), reserveBytes = 0, freeBytes = { free })
    }

    @After
    fun tearDown() = store.close()

    @Test
    fun downloadsEveryFileThenActivates() = runTest {
        val m = manifest(2, "a", "b")
        api.manifest = ApiResult.Ok(m)
        val s = syncer()

        assertEquals(SyncResult.Done, s.run())

        assertEquals(2L, s.active.value?.version)
        assertEquals(2L, store.active()?.version)
        assertEquals(2L, s.received.value)
        assertEquals(SyncStatus.READY, s.status.value)
        assertTrue(m.files.values.all { cache.verified(it) })
    }

    @Test
    fun sameVersionIsNotDownloadedAgain() = runTest {
        api.manifest = ApiResult.Ok(manifest(2, "a"))
        val s = syncer()
        s.run()
        s.run()
        assertEquals(listOf("a"), api.downloaded)
    }

    @Test
    fun versionZeroActivatesSoTheScreenSaysNothingPublished() = runTest {
        val s = syncer()
        assertEquals(SyncResult.Done, s.run())
        assertEquals(0L, s.active.value?.version)
    }

    @Test
    fun closedWindowWaitsWithoutDownloading() = runTest {
        api.manifest = ApiResult.Ok(manifest(2, "a", config = BoxConfig(zone = "UTC", from = "01:00", to = "05:00")))
        val s = syncer()

        assertEquals(SyncResult.Window, s.run())

        assertTrue(api.downloaded.isEmpty())
        assertNull(s.active.value)
        assertEquals(SyncStatus.WINDOW, s.status.value)

        clock.now = at(2)
        assertEquals(SyncResult.Done, s.run())
        assertEquals(2L, s.active.value?.version)
    }

    @Test
    fun badFileKeepsTheRunningVersion() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        val s = syncer()
        s.run()
        val next = manifest(2, "b")
        api.bodies["b"] = "body of X".toByteArray() // right size, wrong SHA-256
        api.manifest = ApiResult.Ok(next)

        val r = s.run()

        assertTrue(r is SyncResult.Failed)
        assertEquals(1L, s.active.value?.version)
        assertEquals(1L, store.active()?.version)
        assertEquals(SyncStatus.ERROR, s.status.value)
        assertTrue(s.error.value.isNotEmpty())
        assertNull(cache.fileFor(next.files.getValue("b")))
    }

    @Test
    fun badFileThenRestartKeepsTheRunningVersionAndItsFile() = runTest {
        val first = manifest(1, "a")
        api.manifest = ApiResult.Ok(first)
        syncer().run()
        api.manifest = ApiResult.Ok(manifest(2, "b"))
        api.bodies["b"] = "body of X".toByteArray() // right size, wrong SHA-256
        assertTrue(syncer().run() is SyncResult.Failed)

        // Restart over the same database and media folder.
        store.close()
        store = BoxStore(RuntimeEnvironment.getApplication())
        cache = MediaCache(File(tmp.root, "media"), reserveBytes = 0, freeBytes = { free })
        val s = syncer()
        assertEquals(1L, s.active.value?.version)
        assertNotNull(cache.fileFor(first.files.getValue("a")))

        api.bodies["b"] = "body of b".toByteArray()
        assertEquals(SyncResult.Done, s.run())
        assertEquals(2L, s.active.value?.version)
    }

    @Test
    fun notEnoughSpaceFailsBeforeDownloading() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        free = 0
        val r = syncer().run()
        assertEquals(SyncResult.Failed("Thiếu dung lượng"), r)
        assertTrue(api.downloaded.isEmpty())
    }

    @Test
    fun offlineKeepsEverything() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        val s = syncer()
        s.run()
        api.manifest = ApiResult.Network(IOException("refused"))

        assertTrue(s.run() is SyncResult.Failed)
        assertEquals(1L, s.active.value?.version)
        assertTrue(cache.fileFor(store.active()!!.files.getValue("a")) != null)
    }

    @Test
    fun revokedStopsThePass() = runTest {
        api.manifest = ApiResult.Revoked
        assertEquals(SyncResult.Revoked, syncer().run())
    }

    @Test
    fun cleanKeepsOldAndNewFilesButDropsTheRest() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        val s = syncer()
        s.run()
        val stale = File(cache.dir, "stale.mp4").apply { writeText("x") }
        val next = manifest(2, "b", config = BoxConfig(zone = "UTC", from = "01:00", to = "05:00"))
        api.manifest = ApiResult.Ok(next)

        assertEquals(SyncResult.Window, s.run())

        assertFalse(stale.exists())
        assertTrue(cache.fileFor(store.active()!!.files.getValue("a")) != null)
    }

    @Test
    fun newNoticeIsAckedDownloadedAndShown() = runTest {
        val n = Notice("n1", until = at(13), file = api.serve("nf", "notice".toByteArray()))
        api.notice = ApiResult.Ok(n)
        val s = syncer()

        s.run()

        assertEquals(n, s.notice.value)
        assertEquals(n, store.notice())
        assertEquals(listOf(NoticeAck("n1", NoticeState.RECEIVED)), store.pendingAcks())
        assertTrue(cache.fileFor(n.file) != null)
    }

    @Test
    fun withdrawnNoticeIsEnded() = runTest {
        api.notice = ApiResult.Ok(Notice("n1", until = at(13), file = api.serve("nf", "notice".toByteArray())))
        val s = syncer()
        s.run()
        api.notice = ApiResult.Ok(null)

        s.run()

        assertNull(s.notice.value)
        assertNull(store.notice())
        assertEquals(listOf(NoticeAck("n1", NoticeState.ENDED)), store.pendingAcks())
    }

    @Test
    fun replacedNoticeIsEndedAndTheNewOneReceived() = runTest {
        val a = Notice("a", until = at(13), file = api.serve("af", "notice a".toByteArray()))
        val b = Notice("b", until = at(14), file = api.serve("bf", "notice b".toByteArray()))
        api.notice = ApiResult.Ok(a)
        val s = syncer()
        s.run()
        store.ackSent(store.pendingAcks().single())
        api.notice = ApiResult.Ok(b)

        s.run()

        assertEquals(b, s.notice.value)
        assertEquals(
            listOf(NoticeAck("b", NoticeState.RECEIVED), NoticeAck("a", NoticeState.ENDED)),
            store.pendingAcks(),
        )
    }

    @Test
    fun noticeWaitingForTheWindowDoesNotHoldBackAReadySchedule() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        val s = syncer()
        s.run()
        // Version 2 plays the file already on disk; only the notice needs a download.
        api.manifest = ApiResult.Ok(manifest(2, "a", config = BoxConfig(zone = "UTC", from = "01:00", to = "05:00")))
        val n = Notice("n1", until = at(26), file = api.serve("nf", "notice".toByteArray()))
        api.notice = ApiResult.Ok(n)

        assertEquals(SyncResult.Window, s.run())

        assertEquals(2L, s.active.value?.version)
        assertNull(s.notice.value)
        assertEquals(SyncStatus.WINDOW, s.status.value)

        clock.now = at(25) // 01:00 the next day
        assertEquals(SyncResult.Done, s.run())
        assertEquals(n, s.notice.value)
    }

    @Test
    fun brokenNoticeFileDoesNotHoldBackTheScheduleAndIsStillReported() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        val s = syncer()
        s.run()
        api.manifest = ApiResult.Ok(manifest(2, "b"))
        api.notice = ApiResult.Ok(Notice("n1", until = at(13), file = api.serve("nf", "notice".toByteArray())))
        api.bodies["nf"] = "nOtice".toByteArray() // right size, wrong SHA-256

        val r = s.run()

        assertEquals(2L, s.active.value?.version)
        assertNull(s.notice.value)
        assertEquals(SyncResult.Failed("Sai SHA-256 nf.mp4"), r)
        assertEquals(SyncStatus.ERROR, s.status.value)
        assertEquals("Sai SHA-256 nf.mp4", s.error.value)
    }

    @Test
    fun revokedWhileFetchingTheNoticeStopsThePass() = runTest {
        api.manifest = ApiResult.Ok(manifest(1, "a"))
        api.notice = ApiResult.Ok(Notice("n1", until = at(13), file = api.serve("nf", "notice".toByteArray())))
        val asked = mutableListOf<String>()
        val revoking = object : DeviceApi by api {
            override suspend fun <T> file(id: String, consume: (InputStream) -> T): ApiResult<T> {
                asked += id
                return ApiResult.Revoked
            }
        }

        assertEquals(SyncResult.Revoked, Syncer(revoking, store, cache, clock).run())

        assertEquals(listOf("nf"), asked)
    }

    @Test
    fun restartReadsWhatWasActivated() = runTest {
        api.manifest = ApiResult.Ok(manifest(3, "a"))
        syncer().run()
        assertEquals(3L, syncer().active.value?.version)
        assertEquals(3L, syncer().received.value)
    }
}

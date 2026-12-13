package vn.toantrung.led.cache

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.security.MessageDigest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder
import vn.toantrung.led.protocol.FileEntry

class MediaCacheTest {
    @get:Rule val tmp = TemporaryFolder()
    private lateinit var dir: File
    private var free = Long.MAX_VALUE
    private lateinit var cache: MediaCache

    @Before
    fun setUp() {
        dir = tmp.newFolder("media")
        cache = MediaCache(dir, reserveBytes = 10, freeBytes = { free })
    }

    private fun sha(b: ByteArray) = MediaCache.hex(MessageDigest.getInstance("SHA-256").digest(b))

    private fun entry(content: String, kind: String = "video", id: String = content): FileEntry {
        val b = content.toByteArray()
        return FileEntry(id = id, kind = kind, sha = sha(b), bytes = b.size.toLong())
    }

    private fun noPart() = assertTrue(dir.listFiles().orEmpty().none { it.name.endsWith(MediaCache.PART) })

    @Test
    fun writeFailureIsDiskErrorNotNetwork() {
        val e = entry("video")
        File(dir, e.sha + MediaCache.PART).mkdir() // the .part file cannot be opened for writing
        val r = cache.store(e, "video".byteInputStream())
        assertTrue(r is StoreResult.DiskError)
        assertNull(cache.fileFor(e))
    }

    @Test
    fun streamCutIsThrownAsIOException() {
        val e = entry("long video body")
        val cut = object : InputStream() {
            var n = 0
            override fun read(): Int = if (n++ < 3) 'x'.code else throw IOException("connection reset")
        }
        assertThrows(IOException::class.java) { cache.store(e, cut) }
        noPart()
    }

    @Test
    fun reserveIsFivePercentOfTheVolumeAtMost500Mb() {
        val r = MediaCache.reserveFor(File(dir, "not/created/yet"))
        assertEquals(minOf(dir.totalSpace / 20, MediaCache.MAX_RESERVE_BYTES), r)
        assertTrue(r > 0)
    }

    @Test
    fun storesVerifiedFileUnderShaName() {
        val e = entry("hello video")
        val r = cache.store(e, "hello video".byteInputStream())
        val f = (r as StoreResult.Stored).file
        assertEquals(e.sha + ".mp4", f.name)
        assertEquals("hello video", f.readText())
        assertEquals(f, cache.fileFor(e))
        assertTrue(cache.verified(e))
        noPart()
    }

    @Test
    fun imagesGetPngName() {
        val e = entry("png bytes", kind = "image")
        assertTrue(cache.target(e).name.endsWith(".png"))
    }

    @Test
    fun wrongShaLeavesNothing() {
        val e = entry("expected")
        assertEquals(StoreResult.WrongSha, cache.store(e, "tampered".byteInputStream()))
        assertNull(cache.fileFor(e))
        noPart()
    }

    @Test
    fun shortAndLongBodiesAreWrongSize() {
        val e = entry("exactly this")
        assertEquals(StoreResult.WrongSize, cache.store(e, "exactly".byteInputStream()))
        assertEquals(StoreResult.WrongSize, cache.store(e, "exactly this and more".byteInputStream()))
        assertNull(cache.fileFor(e))
        noPart()
    }

    @Test
    fun pausedDownloadLeavesNothing() {
        val e = entry("x".repeat(200_000))
        var chunks = 0
        val r = cache.store(e, "x".repeat(200_000).byteInputStream()) { chunks++ < 1 }
        assertEquals(StoreResult.Paused, r)
        assertNull(cache.fileFor(e))
        noPart()
    }

    @Test
    fun refusesWhenFreeSpaceBelowFileAndReserve() {
        val e = entry("0123456789") // 10 bytes + reserve 10
        free = 19
        assertEquals(StoreResult.NoSpace, cache.store(e, "0123456789".byteInputStream()))
        free = 20
        assertTrue(cache.store(e, "0123456789".byteInputStream()) is StoreResult.Stored)
    }

    @Test
    fun corruptFileWithRightSizeIsReplaced() {
        val e = entry("good data")
        cache.target(e).writeText("bad! data") // same length, wrong content
        assertNotNull(cache.fileFor(e))
        assertFalse(cache.verified(e))
        assertTrue(cache.store(e, "good data".byteInputStream()) is StoreResult.Stored)
        assertTrue(cache.verified(e))
    }

    @Test
    fun cleanKeepsOnlyListedFiles() {
        val keep = entry("keep me")
        val drop = entry("drop me")
        cache.store(keep, "keep me".byteInputStream())
        cache.store(drop, "drop me".byteInputStream())
        File(dir, "leftover" + MediaCache.PART).writeText("x")
        assertEquals(2, cache.clean(listOf(keep)))
        assertNotNull(cache.fileFor(keep))
        assertNull(cache.fileFor(drop))
        noPart()
    }
}

package vn.toantrung.led.cache

import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.io.InputStream
import java.nio.file.Files
import java.nio.file.StandardCopyOption
import java.security.MessageDigest
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.MediaFiles

/** Result of [MediaCache.store]. Only [Stored] leaves a file behind. */
sealed interface StoreResult {
    data class Stored(val file: File) : StoreResult

    /** [MediaCache.store]'s `keepGoing` said stop (download window closed, Box revoked, app closing). */
    data object Paused : StoreResult

    data object WrongSize : StoreResult

    data object WrongSha : StoreResult

    /** Not enough free space for the file plus the reserve. Nothing was written. */
    data object NoSpace : StoreResult

    /** Writing to local storage failed (disk full, I/O error). Not a network problem. */
    data class DiskError(val message: String) : StoreResult
}

/**
 * Verified media on local storage, one file per SHA-256: `<sha>.mp4` or `<sha>.png`.
 * Same names as the Java pilot, so files already on a Box stay valid after the switch.
 *
 * All methods do blocking I/O: call them from `Dispatchers.IO`.
 */
class MediaCache(
    val dir: File,
    private val reserveBytes: Long = reserveFor(dir),
    private val freeBytes: (File) -> Long = { it.usableSpace },
) : MediaFiles {
    init {
        dir.mkdirs()
    }

    fun target(entry: FileEntry): File = File(dir, entry.sha + if (entry.kind == "image") ".png" else ".mp4")

    /** Cheap check for the player: right name and size. The SHA-256 was checked in [store]. */
    override fun fileFor(entry: FileEntry): File? = target(entry).takeIf { it.isFile && it.length() == entry.bytes }

    /** Full check: size and SHA-256 of the file already on disk. */
    fun verified(entry: FileEntry): Boolean {
        val f = fileFor(entry) ?: return false
        return f.inputStream().use { hex(sha256(it, null, { true }).digest) } == entry.sha
    }

    /** Free bytes on the cache's volume (the `Free` field of the heartbeat). */
    fun free(): Long = freeBytes(dir)

    fun hasRoomFor(entry: FileEntry): Boolean = free() >= entry.bytes + reserveBytes

    /**
     * Copies [source] into `<sha>.part` and renames it to [target] only when size and SHA-256 match.
     * [keepGoing] is asked between chunks. The `.part` file never survives a failed or paused call.
     * An [IOException] while reading [source] (stream cut) is thrown; one while writing is [StoreResult.DiskError].
     */
    fun store(entry: FileEntry, source: InputStream, keepGoing: () -> Boolean = { true }): StoreResult {
        if (fileFor(entry) != null && verified(entry)) return StoreResult.Stored(target(entry))
        if (!hasRoomFor(entry)) return StoreResult.NoSpace
        val part = File(dir, entry.sha + PART)
        try {
            val copy = disk { FileOutputStream(part) }.use { out ->
                sha256(source, out, keepGoing, limit = entry.bytes).also { disk { out.fd.sync() } }
            }
            return when {
                copy.paused -> StoreResult.Paused
                copy.bytes != entry.bytes -> StoreResult.WrongSize
                hex(copy.digest) != entry.sha -> StoreResult.WrongSha
                else -> {
                    val out = target(entry)
                    disk { Files.move(part.toPath(), out.toPath(), StandardCopyOption.ATOMIC_MOVE, StandardCopyOption.REPLACE_EXISTING) }
                    StoreResult.Stored(out)
                }
            }
        } catch (e: DiskFailure) {
            return StoreResult.DiskError(e.cause?.message ?: e.cause.toString())
        } finally {
            part.delete()
        }
    }

    /**
     * Deletes every file that is not the target of an entry in [keep], `.part` leftovers included.
     * Call only after the new version is activated, so the old one keeps playing until then.
     */
    fun clean(keep: Collection<FileEntry>): Int {
        val names = keep.mapTo(HashSet()) { target(it).name }
        return dir.listFiles().orEmpty().count { it.name !in names && it.delete() }
    }

    private class Copy(val bytes: Long, val digest: ByteArray, val paused: Boolean)

    /** A write to local storage failed. Not an [IOException], so it is never taken for a network error. */
    private class DiskFailure(cause: IOException) : RuntimeException(cause)

    private inline fun <T> disk(write: () -> T): T =
        try {
            write()
        } catch (e: IOException) {
            throw DiskFailure(e)
        }

    /** Reads [input] to the end (or one byte past [limit]), hashing it and copying it to [out]. */
    private fun sha256(input: InputStream, out: FileOutputStream?, keepGoing: () -> Boolean, limit: Long = Long.MAX_VALUE): Copy {
        val md = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(CHUNK)
        var total = 0L
        while (true) {
            if (!keepGoing()) return Copy(total, md.digest(), paused = true)
            val n = input.read(buf)
            if (n < 0) break
            md.update(buf, 0, n)
            if (out != null) disk { out.write(buf, 0, n) }
            total += n
            if (total > limit) break
        }
        return Copy(total, md.digest(), paused = false)
    }

    companion object {
        /** Upper bound of [reserveFor], the same as Android's own "storage low" threshold. */
        const val MAX_RESERVE_BYTES = 500L * 1024 * 1024

        /**
         * Free space a download must leave on [dir]'s volume: 5% of the volume, at most 500 MB.
         * That is where Android starts warning "storage low", and below it SQLite, ExoPlayer and
         * other apps start failing to write.
         */
        fun reserveFor(dir: File): Long {
            val volume = generateSequence(dir.absoluteFile) { it.parentFile }.firstOrNull { it.exists() }
            return minOf((volume?.totalSpace ?: 0) / 20, MAX_RESERVE_BYTES)
        }
        const val PART = ".part"
        private const val CHUNK = 64 * 1024

        private const val DIGITS = "0123456789abcdef"

        fun hex(bytes: ByteArray): String =
            buildString(bytes.size * 2) {
                for (b in bytes) append(DIGITS[(b.toInt() shr 4) and 15]).append(DIGITS[b.toInt() and 15])
            }
    }
}

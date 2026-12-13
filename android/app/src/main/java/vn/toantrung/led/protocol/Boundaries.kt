package vn.toantrung.led.protocol

import java.io.File
import kotlinx.coroutines.flow.StateFlow

/*
 * Boundary between the two Android roles (see android/README.md, "Ranh giới giữa hai người").
 * Minh Hiền (sync/cache/storage) implements these; Chí Thái (scheduler/playback/ui) consumes them.
 * Changing a signature here needs both people to agree.
 */

/** The activated manifest and the current notice. Both survive restarts and stay offline. */
interface ManifestSource {
    /** Last fully downloaded and activated manifest, or null before the first activation. */
    val active: StateFlow<Manifest?>

    /** Notice whose file is ready on disk, or null. */
    val notice: StateFlow<Notice?>
}

/** Verified media files on local storage. */
interface MediaFiles {
    /** The verified file for [entry], or null if it is not ready yet (skip that item). */
    fun fileFor(entry: FileEntry): File?
}

/** Time the Box can trust (server time carried forward), not the raw device clock. */
interface TrustedClock {
    /** Epoch ms, or null when there is no trustworthy time (show the idle screen). */
    fun nowMs(): Long?
}

/** Proof-of-play log. Entries are stored locally and uploaded by sync/. */
interface PlayLog {
    /** Records a play that has just started. Left open, it becomes `unknown` after a power cut. */
    fun open(event: PlayEvent)

    /** Closes a play started with [open]. */
    fun close(id: String, playedMs: Long, outcome: Outcome)

    /** Reports what the Box did with a notice. */
    fun noticeState(noticeId: String, state: NoticeState)
}

/** Sync state, also the `State` field of the heartbeat. The raw strings are the pilot's. */
enum class SyncStatus(val wire: String) {
    WAITING("waiting"),
    DOWNLOADING("downloading"),
    WINDOW("window"),
    ERROR("error"),
    READY("ready"),
}

/** How the Box stands with the server, for the status screens. */
interface SyncInfo {
    /** Newest version the server has published for this Box; compare with [ManifestSource.active]. */
    val received: StateFlow<Long>

    val status: StateFlow<SyncStatus>

    /** Last sync failure in words, "" after a good pass. */
    val error: StateFlow<String>

    /**
     * Server time (epoch ms) of the last heartbeat the server answered, null until the first one
     * after start-up. "Last contact x ago" is `TrustedClock.nowMs() - lastContactMs`.
     */
    val lastContactMs: StateFlow<Long?>
}

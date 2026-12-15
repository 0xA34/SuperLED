package vn.toantrung.led.scheduler

import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.Slot

/**
 * One item to play. [position] is its place in the published playlist, so the same media listed
 * twice stays two clips. [seconds] is how long an image stays; a video always plays to its end.
 */
data class Clip(val file: FileEntry, val seconds: Int, val position: Int = 0)

/** Why the clips were chosen. */
sealed interface Source {
    /** Nothing to play: the idle screen. */
    data object None : Source

    data class Urgent(val notice: Notice) : Source

    data class Scheduled(val slot: Slot) : Source

    data object Fallback : Source
}

/** What the Box should be playing right now, decided by [Scheduler.choose]. */
data class Selection(
    /** Manifest version the choice was made from, reported with every play. 0 without a manifest. */
    val version: Long = 0,
    val source: Source = Source.None,
    val clips: List<Clip> = emptyList(),
) {
    /**
     * Identifies the playlist. While it stays the same, a clip that expires (or becomes valid) is
     * taken out of (or added to) the running playlist; a different group starts a new playlist.
     */
    val group: String
        get() =
            when (source) {
                Source.None -> ""
                is Source.Urgent -> "notice/${source.notice.id}"
                is Source.Scheduled -> "$version/${source.slot.id}"
                Source.Fallback -> "$version/fallback"
            }

    companion object {
        /** Nothing to choose from: no manifest or no trusted time. */
        val NONE = Selection()
    }
}

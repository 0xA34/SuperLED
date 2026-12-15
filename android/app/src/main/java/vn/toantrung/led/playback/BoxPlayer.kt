package vn.toantrung.led.playback

import android.content.Context
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import androidx.annotation.OptIn
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultLoadControl
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.ui.PlayerView
import kotlin.math.min
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.MediaFiles
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayLog
import vn.toantrung.led.scheduler.Clip
import vn.toantrung.led.scheduler.Selection
import vn.toantrung.led.scheduler.Source

/**
 * Plays a [Selection] with ExoPlayer: local videos and images in one looping playlist, so the next
 * item is prepared before the current one ends. Reports plays to [recorder] and notices to [log].
 *
 * Main thread only. The decoder is held only between [start] and [release].
 */
@OptIn(UnstableApi::class)
class BoxPlayer(
    private val context: Context,
    private val view: PlayerView,
    private val files: MediaFiles,
    private val recorder: PlayRecorder,
    private val log: PlayLog,
    private val elapsed: () -> Long = SystemClock::elapsedRealtime,
) {
    /** Why a file did not play. Until [retryAt] (elapsed time) it is set aside, see [playable]. */
    private class Failure(var reason: String, var timesSetAside: Int = 0, var retryAt: Long = 0)

    private val handler = Handler(Looper.getMainLooper())

    /** Null outside [start] and [release]. Visible to tests. */
    internal var exo: ExoPlayer? = null
        private set

    /** What ExoPlayer holds. Null when the next [show] must start the playlist afresh. */
    private var loaded: Selection? = null
    private var held = false

    /** Id of the notice last reported as playing, until it is reported as ended. */
    private var announced = ""

    /** The last clip that really started. */
    private var started: Clip? = null

    /** Files that failed, by SHA-256, until they play to the end or are no longer wanted. */
    private val broken = LinkedHashMap<String, Failure>()

    /** Failures in a row since a clip last played to the end. */
    private var failures = 0
    private val retry = Runnable { skipBroken() }

    /** The clip on screen (or about to be), null when idle. */
    val current: Clip?
        get() = if (held) null else exo?.currentMediaItem?.clip

    val selection: Selection
        get() = loaded ?: Selection.NONE

    /** Names the clips that cannot be played, "" when all is well. Sent with the heartbeat. */
    val problem: String
        get() = broken.values.joinToString("; ") { it.reason }

    /**
     * False for the files of a playlist in which nothing would play. Leaving them out of the choice
     * lets the fallback take over; after a while they are tried again.
     */
    fun playable(file: FileEntry): Boolean = broken[file.sha].let { it == null || elapsed() >= it.retryAt }

    fun start() {
        if (exo != null) return
        val player = ExoPlayer.Builder(context).setLoadControl(smallBuffers()).build()
        player.repeatMode = Player.REPEAT_MODE_ALL
        player.addListener(listener)
        view.player = player
        exo = player
        loaded = null
    }

    fun release() {
        val player = exo ?: return
        recorder.finish(Outcome.INTERRUPTED)
        handler.removeCallbacks(retry)
        view.player = null
        player.release()
        exo = null
        loaded = null
        held = false
    }

    /** Call often with the latest choice. Nothing on screen changes while the choice stays the same. */
    fun show(next: Selection) {
        val player = exo ?: return
        if (held) return
        recorder.tick()
        forgetFailures(next)
        val now = loaded
        if (now == null || now.group != next.group) {
            replace(player, next)
        } else {
            loaded = next
            if (now.clips != next.clips) update(player, next.clips)
        }
        if (player.isPlaying) onStarted()
    }

    /** Stops for a test pattern, which must not count as a play. */
    fun hold() {
        held = true
        recorder.finish(Outcome.INTERRUPTED)
        handler.removeCallbacks(retry)
        exo?.pause()
    }

    /** Ends [hold]. The next [show] starts the playlist that is due by then. */
    fun resume() {
        held = false
        loaded = null
    }

    private fun replace(player: ExoPlayer, next: Selection) {
        recorder.finish(Outcome.INTERRUPTED)
        val notice = (next.source as? Source.Urgent)?.notice?.id.orEmpty()
        if (announced.isNotEmpty() && announced != notice) {
            log.noticeState(announced, NoticeState.ENDED)
            announced = ""
        }
        handler.removeCallbacks(retry)
        failures = 0
        loaded = next
        player.setMediaItems(next.clips.mapNotNull(::item), true)
        if (next.clips.isEmpty()) {
            player.stop()
        } else {
            player.prepare()
            player.play()
        }
    }

    /**
     * Same playlist, but some clips expired or became valid. The clip on screen carries on unless
     * it is the one that expired; then the next valid one starts (SRS VH-04).
     */
    private fun update(player: ExoPlayer, next: List<Clip>) {
        val old = List(player.mediaItemCount) { player.getMediaItemAt(it).clip }
        val index = player.currentMediaItemIndex
        if (old.getOrNull(index) !in next) {
            val following = (1 until old.size).map { (index + it) % old.size }.firstOrNull { old[it] in next }
            if (following == null) return replace(player, selection)
            recorder.finish(Outcome.INTERRUPTED)
            // Move away first: removing the last item while it plays would end the playlist.
            player.seekTo(following, 0)
        }
        for (i in old.indices.reversed()) if (old[i] !in next) player.removeMediaItem(i)
        next.forEachIndexed { i, clip -> if (clip !in old) item(clip)?.let { player.addMediaItem(i, it) } }
    }

    /** A new version gets a fresh try. Otherwise only files still wanted or set aside are remembered. */
    private fun forgetFailures(next: Selection) {
        if (broken.isEmpty()) return
        if (loaded?.version != next.version) broken.clear()
        val wanted = next.clips.map { it.file.sha }.toSet()
        broken.entries.removeAll { (sha, failure) -> sha !in wanted && elapsed() >= failure.retryAt }
    }

    private fun item(clip: Clip): MediaItem? {
        val file = files.fileFor(clip.file) ?: return null
        val b = MediaItem.Builder().setUri(Uri.fromFile(file)).setMediaId(clip.file.id).setTag(clip)
        if (clip.file.kind == "image") b.setMimeType(MimeTypes.IMAGE_PNG).setImageDurationMs(clip.seconds * 1000L)
        return b.build()
    }

    private val MediaItem.clip: Clip?
        get() = localConfiguration?.tag as? Clip

    private val listener =
        object : Player.Listener {
            override fun onMediaItemTransition(item: MediaItem?, reason: Int) {
                when (reason) {
                    Player.MEDIA_ITEM_TRANSITION_REASON_AUTO,
                    Player.MEDIA_ITEM_TRANSITION_REASON_REPEAT -> {
                        recorder.finish(Outcome.COMPLETE)
                        failures = 0
                        started?.let { broken.remove(it.file.sha) }
                    }
                    Player.MEDIA_ITEM_TRANSITION_REASON_SEEK -> recorder.finish(Outcome.INTERRUPTED)
                    else -> return // the playlist was changed by replace() or update()
                }
                if (exo?.isPlaying == true) onStarted()
            }

            override fun onIsPlayingChanged(isPlaying: Boolean) {
                recorder.running(isPlaying)
                if (isPlaying) onStarted()
            }

            override fun onPlayerError(error: PlaybackException) = failed(error.errorCodeName)
        }

    private fun onStarted() {
        val clip = current ?: return
        val now = loaded ?: return
        started = clip
        recorder.start(clip, now.version)
        val source = now.source
        if (source is Source.Urgent && announced != source.notice.id) {
            announced = source.notice.id
            log.noticeState(announced, NoticeState.PLAYING)
        }
    }

    /**
     * A broken file must not stop the others: go on with the next clip at once. When the whole
     * playlist has failed, and failed again after a short pause, set its files aside so that the
     * next choice is something else (the fallback, or the idle screen).
     */
    internal fun failed(reason: String) {
        val clip = current ?: return
        val now = loaded ?: return
        if (recorder.isOpen) {
            recorder.finish(Outcome.ERROR)
        } else if (clip.file.sha !in broken) {
            recorder.failed(clip, now.version) // once, not at every retry
        }
        val failure = broken.getOrPut(clip.file.sha) { Failure("") }
        failure.reason = "Không phát được ${clip.file.name} ($reason)"
        failures++
        handler.removeCallbacks(retry)
        val round = now.clips.size
        // A playlist that was set aside before has had its second chance.
        if (failures >= if (failure.timesSetAside == 0) 2 * round else round) {
            setAside(now.clips)
        } else {
            handler.postDelayed(retry, if (failures == round) PAUSE_MS else 0)
        }
    }

    /** Waits 10 s before the first new try, then twice as long each time, up to about 20 minutes. */
    private fun setAside(clips: List<Clip>) {
        for (failure in clips.mapNotNull { broken[it.file.sha] }.distinct()) {
            failure.retryAt = elapsed() + (SET_ASIDE_MS shl min(failure.timesSetAside, MAX_SHIFT))
            failure.timesSetAside++
        }
    }

    private fun skipBroken() {
        val player = exo ?: return
        if (held) return
        if (player.mediaItemCount > 1) player.seekToNextMediaItem()
        player.prepare()
        player.play()
    }

    /**
     * The files are local, so a few seconds of buffer are plenty. ExoPlayer's defaults keep up to
     * 50 s in memory, more than 100 MB for a high bitrate video on a Box with little RAM.
     */
    private fun smallBuffers() =
        DefaultLoadControl.Builder()
            .setBufferDurationsMs(BUFFER_MS, BUFFER_MS, START_MS, START_MS)
            .setTargetBufferBytes(BUFFER_BYTES)
            .setPrioritizeTimeOverSizeThresholds(false)
            .build()

    companion object {
        private const val PAUSE_MS = 1_500L
        private const val SET_ASIDE_MS = 10_000L
        private const val MAX_SHIFT = 7
        private const val BUFFER_MS = 10_000
        private const val START_MS = 500
        private const val BUFFER_BYTES = 32 * 1024 * 1024
    }
}

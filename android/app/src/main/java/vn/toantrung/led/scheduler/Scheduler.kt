package vn.toantrung.led.scheduler

import java.time.Instant
import java.time.ZoneId
import java.time.ZonedDateTime
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.Plan
import vn.toantrung.led.protocol.Slot

/**
 * Chooses what to play, with the same rules as `active` and `winner` in server/plans.go.
 * No Android and no I/O, so it gives the same answer online and offline.
 */
object Scheduler {
    /** How long a notice or fallback image stays before it is shown again. */
    const val DEFAULT_IMAGE_SECONDS = 10

    /**
     * A notice that is still running, then the winning slot, then the fallback.
     *
     * @param nowMs trusted time; without it neither the schedule nor expiry can be checked, so
     *   nothing is chosen and the Box shows the idle screen.
     * @param ready whether the file can be played: on disk and not known to fail. Others are skipped.
     */
    fun choose(
        manifest: Manifest?,
        notice: Notice?,
        boxId: String,
        nowMs: Long?,
        ready: (FileEntry) -> Boolean = { true },
    ): Selection {
        if (nowMs == null) return Selection.NONE
        fun playable(f: FileEntry) = valid(f, nowMs) && ready(f)

        if (notice != null && nowMs < notice.until && playable(notice.file)) {
            return Selection(
                manifest?.version ?: 0,
                Source.Urgent(notice),
                listOf(Clip(notice.file, DEFAULT_IMAGE_SECONDS)),
            )
        }
        if (manifest == null) return Selection.NONE

        val slot = winner(manifest.plan, boxId, Instant.ofEpochMilli(nowMs).atZone(zoneOf(manifest.config.zone)))
        if (slot != null) {
            val items = manifest.plan.lists.firstOrNull { it.id == slot.list }?.items.orEmpty()
            val clips =
                items.mapIndexedNotNull { i, item ->
                    manifest.files[item.media]?.takeIf(::playable)?.let { file ->
                        Clip(file, if (item.seconds > 0) item.seconds else DEFAULT_IMAGE_SECONDS, i)
                    }
                }
            if (clips.isNotEmpty()) return Selection(manifest.version, Source.Scheduled(slot), clips)
        }
        // No slot now, or nothing in its playlist can be played.
        val fallback = manifest.files[manifest.plan.fallback]?.takeIf(::playable) ?: return Selection(manifest.version)
        return Selection(manifest.version, Source.Fallback, listOf(Clip(fallback, DEFAULT_IMAGE_SECONDS)))
    }

    /** Highest priority wins; at the same priority a slot for this Box beats one for the whole unit. */
    fun winner(plan: Plan, boxId: String, at: ZonedDateTime): Slot? {
        var best: Slot? = null
        for (slot in plan.slots) {
            if (slot.box.isNotEmpty() && slot.box != boxId || !active(slot, at)) continue
            val top = best
            if (top == null || slot.priority > top.priority || slot.priority == top.priority && slot.box.isNotEmpty()) best = slot
        }
        return best
    }

    /** A slot that crosses midnight (22:00–02:00) belongs to the day it started on. */
    private fun active(slot: Slot, at: ZonedDateTime): Boolean {
        val start = minuteOf(slot.start) ?: return false
        val end = minuteOf(slot.end) ?: return false
        val now = at.hour * 60 + at.minute
        var day = at.toLocalDate()
        when {
            start < end -> if (now !in start until end) return false
            now < end -> day = day.minusDays(1)
            now < start -> return false
        }
        val date = day.toString() // yyyy-MM-dd, so text order is date order
        return (slot.first.isEmpty() || date >= slot.first) &&
            (slot.last.isEmpty() || date <= slot.last) &&
            day.dayOfWeek.value in slot.days
    }

    /** From is inclusive, until is exclusive, 0 means no limit. */
    private fun valid(f: FileEntry, nowMs: Long): Boolean = nowMs >= f.validFrom && (f.validUntil == 0L || nowMs < f.validUntil)

    /** "09:05" -> 545; null when unreadable. Accepts "9:05" because the server does. */
    private fun minuteOf(hhmm: String): Int? {
        val hour = hhmm.substringBefore(':', "").toIntOrNull()?.takeIf { it in 0..23 } ?: return null
        val minute = hhmm.substringAfter(':').toIntOrNull()?.takeIf { it in 0..59 } ?: return null
        return hour * 60 + minute
    }

    private fun zoneOf(id: String): ZoneId = runCatching { ZoneId.of(id) }.getOrElse { ZoneId.of("Asia/Ho_Chi_Minh") }
}

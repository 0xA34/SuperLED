package vn.toantrung.led.scheduler

import java.time.ZonedDateTime
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Test
import vn.toantrung.led.protocol.Config
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Item
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.MediaList
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.Plan
import vn.toantrung.led.protocol.Slot

class SchedulerTest {
    private val everyDay = (1..7).toList()

    private fun at(iso: String) = ZonedDateTime.parse("$iso+07:00[Asia/Ho_Chi_Minh]")

    private fun ms(iso: String) = at(iso).toInstant().toEpochMilli()

    private fun file(id: String, from: Long = 0, until: Long = 0) =
        FileEntry(id = id, name = "$id.mp4", sha = id, bytes = 1, validFrom = from, validUntil = until)

    private fun slot(id: String, start: String, end: String, box: String = "", priority: Int = 0, list: String = "L", days: List<Int> = everyDay) =
        Slot(id = id, name = id, box = box, list = list, start = start, end = end, days = days, priority = priority)

    private fun manifest(
        slots: List<Slot>,
        items: List<Item> = listOf(Item("a", 5), Item("b", 7)),
        files: List<FileEntry> = listOf(file("a"), file("b"), file("spare")),
        fallback: String = "spare",
    ) = Manifest(3, Config(), Plan(listOf(MediaList("L", "L", items)), slots, fallback), files.associateBy { it.id })

    private fun ids(s: Selection) = s.clips.map { it.file.id }

    // Cases of the Java pilot (OfflineTest), NT-02, NT-10, NT-11

    @Test
    fun overnightSlotEndsAtTheBoundary() {
        // Monday evening only, and the night belongs to the Monday it started on.
        val plan = Plan(slots = listOf(slot("s", "22:00", "02:00", days = listOf(1)).copy(first = "2026-12-07", last = "2026-12-07")))
        val before = at("2026-12-08T01:59:00")
        assertEquals("s", Scheduler.winner(plan, "A", before)?.id)
        assertNull(Scheduler.winner(plan, "A", before.plusMinutes(1)))
        assertNull(Scheduler.winner(plan, "A", at("2026-12-07T21:59:00")))
        assertEquals("s", Scheduler.winner(plan, "A", at("2026-12-07T22:00:00"))?.id)
        assertNull("the next evening is a Tuesday", Scheduler.winner(plan, "A", at("2026-12-08T22:00:00")))
        assertNull("01:00 on Monday belongs to Sunday", Scheduler.winner(plan, "A", at("2026-12-07T01:00:00")))
    }

    @Test
    fun noticeRunsUntilItsEndThenExpiryEmptiesTheScreen() {
        val m = manifest(emptyList(), files = listOf(file("spare", until = 2600)))
        val notice = Notice("n", 2000, file("notice"))
        assertEquals("notice/n", Scheduler.choose(m, notice, "box", 1999).group)
        assertEquals(listOf("spare"), ids(Scheduler.choose(m, notice, "box", 2000)))
        assertEquals(listOf("spare"), ids(Scheduler.choose(m, notice, "box", 2599)))
        assertEquals(Selection(3), Scheduler.choose(m, notice, "box", 2600))
        assertEquals("no trusted time", Selection.NONE, Scheduler.choose(m, notice, "box", null))
    }

    // Priorities

    @Test
    fun boxSlotBeatsUnitSlotAtTheSamePriorityOnly() {
        val unit = slot("unit", "08:00", "12:00")
        val box = slot("box", "09:00", "09:15", box = "A")
        val nine = at("2026-12-08T09:00:00")
        for (slots in listOf(listOf(unit, box), listOf(box, unit))) {
            assertEquals("box", Scheduler.winner(Plan(slots = slots), "A", nine)?.id)
            assertEquals("another Box keeps the unit slot", "unit", Scheduler.winner(Plan(slots = slots), "B", nine)?.id)
            assertEquals("back to the unit slot", "unit", Scheduler.winner(Plan(slots = slots), "A", nine.plusMinutes(15))?.id)
        }
        val urgent = Plan(slots = listOf(box, unit.copy(priority = 5)))
        assertEquals("unit", Scheduler.winner(urgent, "A", nine)?.id)
    }

    @Test
    fun daysAndDateRangeAreInclusive() {
        val plan = Plan(slots = listOf(slot("s", "9:00", "10:00", days = listOf(2, 3)).copy(first = "2026-12-08", last = "2026-12-09")))
        assertNull(Scheduler.winner(plan, "A", at("2026-12-07T09:30:00")))
        assertEquals("s", Scheduler.winner(plan, "A", at("2026-12-08T09:30:00"))?.id)
        assertEquals("s", Scheduler.winner(plan, "A", at("2026-12-09T09:59:59"))?.id)
        assertNull(Scheduler.winner(plan, "A", at("2026-12-09T10:00:00")))
        assertNull(Scheduler.winner(plan, "A", at("2026-12-15T09:30:00")))
    }

    @Test
    fun unreadableSlotIsSkippedInsteadOfStoppingTheBox() {
        val plan = Plan(slots = listOf(slot("bad", "", "25:00"), slot("ok", "00:00", "23:59")))
        assertEquals("ok", Scheduler.winner(plan, "A", at("2026-12-08T09:00:00"))?.id)
    }

    // Clips

    @Test
    fun slotPlaysItsListInTheUnitTimeZone() {
        val now = ms("2026-12-08T09:00:00") // 02:00 UTC
        val s = Scheduler.choose(manifest(listOf(slot("s", "09:00", "10:00"))), null, "A", now)
        assertEquals(listOf("a", "b"), ids(s))
        assertEquals(listOf(5, 7), s.clips.map { it.seconds })
        assertEquals(3L, s.version)
        assertEquals("3/s", s.group)
        val utc = manifest(listOf(slot("s", "09:00", "10:00"))).copy(config = Config(zone = "UTC"))
        assertEquals(Source.Fallback, Scheduler.choose(utc, null, "A", now).source)
    }

    @Test
    fun expiredItemLeavesTheListButKeepsTheGroup() {
        val end = ms("2026-12-08T09:30:00")
        val m = manifest(
            listOf(slot("s", "09:00", "10:00")),
            items = listOf(Item("a", 5), Item("b", 5), Item("a", 5)),
            files = listOf(file("a", until = end), file("b"), file("spare")),
        )
        val before = Scheduler.choose(m, null, "A", end - 1)
        val after = Scheduler.choose(m, null, "A", end)
        assertEquals(listOf(0, 1, 2), before.clips.map { it.position })
        assertEquals("both uses of the expired media are gone", listOf(1), after.clips.map { it.position })
        assertEquals(before.group, after.group)
    }

    @Test
    fun fallbackFillsIdleTimeAndFullyExpiredLists() {
        val now = ms("2026-12-08T09:00:00")
        val gone = manifest(listOf(slot("s", "09:00", "10:00")), files = listOf(file("a", until = now), file("b", from = now + 1), file("spare")))
        assertEquals(listOf("spare"), ids(Scheduler.choose(gone, null, "A", now)))
        assertEquals(listOf("b"), ids(Scheduler.choose(gone, null, "A", now + 1)))
        assertEquals(Selection(3), Scheduler.choose(gone.copy(plan = gone.plan.copy(fallback = "")), null, "A", now))
        assertEquals(Selection.NONE, Scheduler.choose(null, null, "A", now))
    }

    @Test
    fun filesNotOnDiskAreSkipped() {
        val now = ms("2026-12-08T09:00:00")
        val m = manifest(listOf(slot("s", "09:00", "10:00")))
        assertEquals(listOf("b"), ids(Scheduler.choose(m, null, "A", now) { it.id != "a" }))
        val notice = Notice("n", now + 1000, file("notice"))
        assertEquals("3/s", Scheduler.choose(m, notice, "A", now) { it.id != "notice" }.group)
    }

    @Test
    fun noticeKeepsItsGroupWhenANewVersionArrives() {
        val now = ms("2026-12-08T09:00:00")
        val notice = Notice("n", now + 1000, file("notice"))
        val m = manifest(listOf(slot("s", "09:00", "10:00")))
        val old = Scheduler.choose(m, notice, "A", now)
        val new = Scheduler.choose(m.copy(version = 4), notice, "A", now)
        assertEquals(old.group, new.group)
        assertEquals(4L, new.version)
        assertNotEquals(
            Scheduler.choose(m, null, "A", now).group,
            Scheduler.choose(m.copy(version = 4), null, "A", now).group,
        )
    }
}

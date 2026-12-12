package vn.toantrung.led.protocol

import kotlinx.serialization.builtins.ListSerializer
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class WireTest {
    /** Shaped like `json.Marshal(Manifest)` in server/plans.go, including Go `null` slices. */
    private val manifestJson =
        """
        {"Version":7,
         "Config":{"Zone":"Asia/Ho_Chi_Minh","Width":1920,"Height":1080,"X":0,"Y":0,"W":1920,"H":1080,
                   "Bitrate":3500,"BoxKbps":800,"SiteKbps":0,"EmailDelay":300,"Fit":"contain",
                   "From":"22:00","To":"05:00","Email":"","Review":false},
         "Plan":{"Lists":[{"ID":"l1","Name":"Sáng","Items":[{"Media":"m1","Seconds":10},{"Media":"m2","Seconds":0}]}],
                 "Slots":[{"ID":"s1","Name":"Tối","Box":"","List":"l1","Start":"22:00","End":"02:00",
                           "First":"","Last":"","Days":[1,2,3],"Priority":1},
                          {"ID":"s2","Name":"","Box":"b1","List":"l1","Start":"09:00","End":"09:15",
                           "First":"2026-12-01","Last":"2026-12-31","Days":null,"Priority":1}],
                 "Fallback":"m2"},
         "Files":{"m1":{"ID":"m1","Name":"a.png","Kind":"image","SHA":"ab","Tag":"tet","Bytes":12,
                        "ValidFrom":0,"ValidUntil":1767225600000,"Seconds":0},
                  "m2":{"ID":"m2","Name":"b.mp4","Kind":"video","SHA":"cd","Tag":"","Bytes":34,
                        "ValidFrom":0,"ValidUntil":0,"Seconds":12.5}}}
        """.trimIndent()

    @Test
    fun parsesManifestFromServer() {
        val m = WireJson.decodeFromString(Manifest.serializer(), manifestJson)
        assertEquals(7L, m.version)
        assertEquals("22:00", m.config.from)
        assertEquals(800, m.config.boxKbps)
        assertEquals(listOf("m1", "m2"), m.plan.lists.single().items.map { it.media })
        assertEquals(listOf(1, 2, 3), m.plan.slots[0].days)
        assertEquals("Go null slice becomes empty list", emptyList<Int>(), m.plan.slots[1].days)
        assertEquals("b1", m.plan.slots[1].box)
        assertEquals(1767225600000L, m.files.getValue("m1").validUntil)
        assertEquals(12.5, m.files.getValue("m2").seconds, 0.0)
    }

    @Test
    fun emptyManifestBeforeFirstPublish() {
        // manifest() in devices.go returns Files: {} and no Version before anything is published.
        val m =
            WireJson.decodeFromString(
                Manifest.serializer(),
                """{"Version":0,"Config":{"Zone":"Asia/Ho_Chi_Minh"},"Plan":{"Lists":[],"Slots":[],"Fallback":""},"Files":{}}""",
            )
        assertEquals(0L, m.version)
        assertTrue(m.files.isEmpty())
    }

    @Test
    fun goNullMapsAndListsBecomeEmpty() {
        val m =
            WireJson.decodeFromString(
                Manifest.serializer(),
                """{"Version":1,"Plan":{"Lists":null,"Slots":null,"Fallback":""},"Files":null}""",
            )
        assertTrue(m.plan.lists.isEmpty())
        assertTrue(m.plan.slots.isEmpty())
        assertTrue(m.files.isEmpty())
    }

    @Test
    fun eventsUseServerFieldNamesAndLowercaseOutcome() {
        val text =
            WireJson.encodeToString(
                ListSerializer(PlayEvent.serializer()),
                listOf(PlayEvent("e1", "m1", "tet", 7, 1000, 9500, Outcome.UNKNOWN)),
            )
        assertEquals(
            """[{"ID":"e1","Media":"m1","Campaign":"tet","Version":7,"Started":1000,"Played":9500,"Outcome":"unknown"}]""",
            text,
        )
    }

    @Test
    fun noticeAckMatchesServerStates() {
        assertEquals(
            """{"ID":"n1","State":"received"}""",
            WireJson.encodeToString(NoticeAck.serializer(), NoticeAck("n1", NoticeState.RECEIVED)),
        )
    }

    @Test
    fun pairMessagesRoundTrip() {
        val meta = Meta("Xiaomi Box", "192.168.1.5", "28", "abc", "1920×1080")
        assertEquals(
            """{"Name":"Xiaomi Box","IP":"192.168.1.5","SDK":"28","Hardware":"abc","Size":"1920×1080"}""",
            WireJson.encodeToString(Meta.serializer(), meta),
        )
        val t = WireJson.decodeFromString(PairTicket.serializer(), """{"Code":"012345","Proof":"p","Expires":99}""")
        assertEquals("012345", t.code)
        val pending = WireJson.decodeFromString(PairPollReply.serializer(), """{"pending":true}""")
        assertTrue(pending.pending)
        val done = WireJson.decodeFromString(PairPollReply.serializer(), """{"id":"b1","token":"t"}""")
        assertEquals("t", done.token)
    }
}

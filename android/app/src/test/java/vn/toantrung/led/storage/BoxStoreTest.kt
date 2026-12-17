package vn.toantrung.led.storage

import android.content.Context
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.annotation.Config
import org.robolectric.annotation.SQLiteMode
import vn.toantrung.led.protocol.FakeMediaFiles
import vn.toantrung.led.protocol.FileEntry
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
@SQLiteMode(SQLiteMode.Mode.NATIVE)
class BoxStoreTest {
    private lateinit var context: Context
    private lateinit var store: BoxStore

    @Before
    fun setUp() {
        context = RuntimeEnvironment.getApplication()
        context.deleteDatabase(BoxStore.DB_NAME)
        store = BoxStore(context)
    }

    @After
    fun tearDown() = store.close()

    private val file = FileEntry(id = "f1", sha = "aa", bytes = 3)
    private fun manifest(v: Long) = Manifest(version = v, files = mapOf("f1" to file))
    private fun ready() = FakeMediaFiles(java.io.File("media"), mutableSetOf("f1"))
    private fun play(id: String) = PlayEvent(id, "f1", "", 1, 1000, 0, Outcome.COMPLETE)

    @Test
    fun activatesOnlyNewerVersionWithAllFilesReady() {
        assertFalse(store.activate(manifest(1), FakeMediaFiles(java.io.File("media"))))
        assertNull(store.active())
        assertTrue(store.activate(manifest(2), ready()))
        assertFalse(store.activate(manifest(2), ready()))
        assertFalse(store.activate(manifest(1), ready()))
        assertEquals(2L, store.active()?.version)
    }

    @Test
    fun activeManifestSurvivesReopen() {
        store.activate(manifest(5), ready())
        store.close()
        store = BoxStore(context)
        assertEquals(5L, store.active()?.version)
        assertEquals(file, store.active()?.files?.get("f1"))
    }

    @Test
    fun readsManifestWrittenByJavaPilot() {
        store.writableDatabase.execSQL(
            "INSERT INTO state VALUES('active', ?)",
            arrayOf("""{"Version":7,"Config":{"Zone":"Asia/Ho_Chi_Minh"},"Plan":{"Lists":null,"Slots":null,"Fallback":""},"Files":{}}"""),
        )
        assertEquals(7L, store.active()?.version)
    }

    @Test
    fun openPlayIsUnknownUntilClosedAndNotSentWhileOpen() {
        store.open(play("p1"))
        assertTrue(store.pendingPlays().isEmpty())
        store.close("p1", 4200, Outcome.COMPLETE)
        val sent = store.pendingPlays().single()
        assertEquals(4200L, sent.played)
        assertEquals(Outcome.COMPLETE, sent.outcome)
    }

    @Test
    fun playLeftOpenByPowerCutIsSentAsUnknown() {
        store.open(play("p1"))
        store.recover()
        assertEquals(Outcome.UNKNOWN, store.pendingPlays().single().outcome)
    }

    @Test
    fun playCutByPowerLossKeepsItsSavedTimeAcrossRestartUntilConfirmed() {
        store.open(PlayEvent("run1", "f1", "", 1, 1000, 3200, Outcome.COMPLETE))
        assertTrue(store.pendingPlays().isEmpty())
        store.close() // power cut: the play is still open
        store = BoxStore(context)
        store.recover()
        val batch = store.pendingPlays()
        assertEquals(Outcome.UNKNOWN, batch.single().outcome)
        assertEquals(3200L, batch.single().played)
        assertEquals(batch, store.pendingPlays()) // still there until the server confirms
        store.confirm(batch)
        assertTrue(store.pendingPlays().isEmpty())
    }

    @Test
    fun confirmDeletesOnlySentPlays() {
        store.open(play("p1")); store.close("p1", 1, Outcome.COMPLETE)
        store.open(play("p2")); store.close("p2", 1, Outcome.ERROR)
        val batch = store.pendingPlays(limit = 1)
        assertEquals(listOf("p1"), batch.map { it.id })
        store.confirm(batch)
        assertEquals(listOf("p2"), store.pendingPlays().map { it.id })
    }

    @Test
    fun ackKeepsLatestAndClearsOnlyWhenUnchanged() {
        store.noticeState("n1", NoticeState.RECEIVED)
        val sent = store.pendingAcks().single()
        store.noticeState("n1", NoticeState.PLAYING)
        store.ackSent(sent)
        assertEquals(listOf(NoticeAck("n1", NoticeState.PLAYING)), store.pendingAcks())
        store.ackSent(store.pendingAcks().single())
        assertTrue(store.pendingAcks().isEmpty())
    }

    @Test
    fun acksOfTwoNoticesDoNotOverwriteEachOther() {
        store.noticeState("a", NoticeState.ENDED)
        store.noticeState("b", NoticeState.RECEIVED)
        assertEquals(listOf(NoticeAck("a", NoticeState.ENDED), NoticeAck("b", NoticeState.RECEIVED)), store.pendingAcks())
    }

    @Test
    fun pilotAckRowIsSentAndCleared() {
        store.writableDatabase.execSQL("INSERT INTO state(k,v) VALUES('ack','{\"ID\":\"n0\",\"State\":\"playing\"}')")
        val ack = store.pendingAcks().single()
        assertEquals(NoticeAck("n0", NoticeState.PLAYING), ack)
        store.ackSent(ack)
        assertTrue(store.pendingAcks().isEmpty())
    }

    @Test
    fun corruptPlayRowIsDroppedInsteadOfBlockingUploads() {
        store.open(play("p1")); store.close("p1", 1, Outcome.COMPLETE)
        store.writableDatabase.execSQL("INSERT INTO play(id,body,open) VALUES('bad','not json',0)")
        store.open(play("p2")); store.close("p2", 1, Outcome.COMPLETE)

        assertEquals(listOf("p1", "p2"), store.pendingPlays().map { it.id })
        assertEquals(listOf("p1", "p2"), store.pendingPlays().map { it.id })
    }

    @Test
    fun clearWipesStateAndPlays() {
        store.activate(manifest(1), ready())
        store.open(play("p1")); store.close("p1", 1, Outcome.COMPLETE)
        store.clear()
        assertNull(store.active())
        assertTrue(store.pendingPlays().isEmpty())
    }
}

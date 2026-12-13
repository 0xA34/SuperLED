package vn.toantrung.led.storage

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import kotlinx.serialization.KSerializer
import kotlinx.serialization.json.Json
import vn.toantrung.led.protocol.MAX_EVENT_BATCH
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.MediaFiles
import vn.toantrung.led.protocol.Notice
import vn.toantrung.led.protocol.NoticeAck
import vn.toantrung.led.protocol.NoticeState
import vn.toantrung.led.protocol.Outcome
import vn.toantrung.led.protocol.PlayEvent
import vn.toantrung.led.protocol.PlayLog
import vn.toantrung.led.protocol.WireJson

/**
 * The Box's SQLite database: active manifest, current notice, pending notice acks and the play log.
 *
 * Same file name and tables as the Java pilot (`LocalStore.java`), and the rows hold the same JSON
 * the server sends, so a Box updated from the pilot keeps its schedule and unsent plays.
 * Every method does disk I/O: call them from `Dispatchers.IO`.
 */
class BoxStore(context: Context, private val json: Json = WireJson) :
    SQLiteOpenHelper(context, DB_NAME, null, 1), PlayLog {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE state(k TEXT PRIMARY KEY,v TEXT NOT NULL)")
        db.execSQL("CREATE TABLE play(id TEXT PRIMARY KEY,body TEXT NOT NULL,open INTEGER DEFAULT 0)")
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {}

    // --- Manifest and notice ---

    fun active(): Manifest? = read(ACTIVE, Manifest.serializer())

    /**
     * Makes [m] the active manifest, in one transaction, only if it is newer than the active one
     * and every file it lists is ready in [media]. Returns false and changes nothing otherwise.
     */
    @Synchronized
    fun activate(m: Manifest, media: MediaFiles): Boolean {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val old = active()
            if (old != null && old.version >= m.version) return false
            if (m.files.values.any { media.fileFor(it) == null }) return false
            write(ACTIVE, Manifest.serializer(), m)
            db.setTransactionSuccessful()
            return true
        } finally {
            db.endTransaction()
        }
    }

    fun notice(): Notice? = read(NOTICE, Notice.serializer())

    /** Stores the notice whose file is ready, or forgets it with null. */
    fun setNotice(n: Notice?) = write(NOTICE, Notice.serializer(), n)

    // --- Notice acks: one per notice, the latest state of each ---
    // The server stores whatever state it gets last (`UPDATE notices SET status`), so an `ended` for
    // notice A must not be overwritten by a `received` for notice B before it is sent.

    /** Acks waiting for upload, oldest first. Includes the single `ack` row left by the Java pilot. */
    fun pendingAcks(): List<NoticeAck> =
        readableDatabase.rawQuery(
            "SELECT v FROM state WHERE k=? OR substr(k,1,?)=? ORDER BY rowid",
            arrayOf(ACK, ACK_PREFIX.length.toString(), ACK_PREFIX),
        ).use {
            buildList {
                while (it.moveToNext()) runCatching { json.decodeFromString(NoticeAck.serializer(), it.getString(0)) }.onSuccess(::add)
            }
        }

    /** Forgets [sent] after the server accepted it, unless a newer state of that notice replaced it meanwhile. */
    @Synchronized
    fun ackSent(sent: NoticeAck) {
        for (key in listOf(ACK_PREFIX + sent.id, ACK)) {
            if (read(key, NoticeAck.serializer()) == sent) write(key, NoticeAck.serializer(), null)
        }
    }

    override fun noticeState(noticeId: String, state: NoticeState) {
        if (noticeId.isNotEmpty()) write(ACK_PREFIX + noticeId, NoticeAck.serializer(), NoticeAck(noticeId, state))
    }

    // --- Play log ---

    /** Stored with outcome `unknown`, so a power cut leaves an honest record. */
    override fun open(event: PlayEvent) = putPlay(event.copy(outcome = Outcome.UNKNOWN), open = true)

    @Synchronized
    override fun close(id: String, playedMs: Long, outcome: Outcome) {
        val body = readableDatabase.rawQuery("SELECT body FROM play WHERE id=? AND open=1", arrayOf(id)).use {
            if (it.moveToFirst()) it.getString(0) else null
        } ?: return
        val event = decodePlay(id, body) ?: return
        putPlay(event.copy(played = playedMs, outcome = outcome), open = false)
    }

    /** Called once at start-up: plays left open by a power cut are sent as `unknown`. */
    fun recover() = writableDatabase.execSQL("UPDATE play SET open=0 WHERE open=1")

    /** Closed plays waiting for upload, oldest first. A row that no longer parses is deleted, not sent. */
    @Synchronized
    fun pendingPlays(limit: Int = MAX_EVENT_BATCH): List<PlayEvent> =
        readableDatabase.rawQuery("SELECT id,body FROM play WHERE open=0 ORDER BY rowid LIMIT ?", arrayOf(limit.toString())).use {
            buildList { while (it.moveToNext()) decodePlay(it.getString(0), it.getString(1))?.let(::add) }
        }

    /** The event in [body], or null after deleting row [id] if it is corrupt (it would block every upload). */
    private fun decodePlay(id: String, body: String): PlayEvent? =
        runCatching { json.decodeFromString(PlayEvent.serializer(), body) }
            .onFailure { writableDatabase.delete("play", "id=?", arrayOf(id)) }
            .getOrNull()

    /** Deletes plays only after `POST /api/box/events` returned 200. */
    @Synchronized
    fun confirm(sent: List<PlayEvent>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            for (e in sent) db.delete("play", "id=? AND open=0", arrayOf(e.id))
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    /** Wipes everything: used when the Box is revoked or moved to another server. */
    @Synchronized
    fun clear() {
        writableDatabase.delete("state", null, null)
        writableDatabase.delete("play", null, null)
    }

    private fun putPlay(e: PlayEvent, open: Boolean) {
        val v = ContentValues()
        v.put("id", e.id)
        v.put("body", json.encodeToString(PlayEvent.serializer(), e))
        v.put("open", if (open) 1 else 0)
        writableDatabase.insertWithOnConflict("play", null, v, SQLiteDatabase.CONFLICT_REPLACE)
    }

    private fun <T> read(key: String, s: KSerializer<T>): T? =
        readableDatabase.rawQuery("SELECT v FROM state WHERE k=?", arrayOf(key)).use {
            if (it.moveToFirst()) runCatching { json.decodeFromString(s, it.getString(0)) }.getOrNull() else null
        }

    private fun <T> write(key: String, s: KSerializer<T>, value: T?) {
        if (value == null) {
            writableDatabase.delete("state", "k=?", arrayOf(key))
            return
        }
        val v = ContentValues()
        v.put("k", key)
        v.put("v", json.encodeToString(s, value))
        writableDatabase.insertWithOnConflict("state", null, v, SQLiteDatabase.CONFLICT_REPLACE)
    }

    companion object {
        const val DB_NAME = "led-control.db"
        private const val ACTIVE = "active"
        private const val NOTICE = "notice"
        /** The pilot's single ack row, read and cleared but no longer written. */
        private const val ACK = "ack"
        private const val ACK_PREFIX = "ack:"
    }
}

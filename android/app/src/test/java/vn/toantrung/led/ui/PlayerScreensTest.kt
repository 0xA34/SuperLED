package vn.toantrung.led.ui

import android.app.Activity
import android.view.View
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.TextView
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import vn.toantrung.led.R
import vn.toantrung.led.protocol.SyncStatus

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [28])
class PlayerScreensTest {
    private lateinit var root: FrameLayout
    private lateinit var screens: PlayerScreens
    private val submitted = mutableListOf<String>()
    private var toolsOpened = 0

    @Before
    fun setup() {
        val activity = Robolectric.buildActivity(Activity::class.java).setup().get()
        root = FrameLayout(activity)
        activity.setContentView(root)
        screens =
            PlayerScreens(
                activity,
                root,
                object : PlayerScreens.Actions {
                    override fun openTools() {
                        toolsOpened++
                    }

                    override fun submitServer(url: String) {
                        submitted += url
                    }
                },
            )
    }

    private fun text(id: Int) = root.findViewById<TextView>(id).text.toString()

    private fun shown(id: Int) = root.findViewById<View>(id).isShown

    private fun device() =
        BoxStatus().apply {
            server = "http://10.0.2.2:8879"
            deviceName = "Google sdk_gphone64"
            ip = "10.0.2.16"
            sdk = "37"
            screenSize = "1080×2400"
            appVersion = "1.0.0"
        }

    private fun pairedIdle() =
        device().apply {
            paired = true
            boxId = "3f2a"
            trustedNowMs = 1_765_526_400_000
            lastContactAgoMs = 3_000
            activeVersion = 0
            sync = SyncStatus.READY
        }

    @Test
    fun pairingShowsGroupedCodeCountdownAndDevice() {
        screens.render(device().apply { pairingCode = "042917"; pairingCodeAgeMs = 28_000 })
        assertTrue(shown(R.id.pairing_root))
        assertFalse(shown(R.id.idle_root))
        assertEquals("042 917", text(R.id.pairing_code))
        assertEquals("Mã còn hiệu lực 4:32", text(R.id.pairing_countdown))
        assertEquals("Đang chờ quản trị viên xác nhận trên web…", text(R.id.pairing_status))
        val details = text(R.id.pairing_details)
        assertTrue(details.contains("Google sdk_gphone64"))
        assertTrue(details.contains("10.0.2.16"))
        assertTrue(details.contains("http://10.0.2.2:8879"))
    }

    @Test
    fun pairingWithoutCodeOrServer() {
        screens.render(device())
        assertEquals("Đang xin mã ghép từ máy chủ…", text(R.id.pairing_status))
        screens.render(device().apply { pairingCode = "042917"; pairingProblem = "Không kết nối được máy chủ." })
        assertEquals("––– –––", text(R.id.pairing_code))
        assertEquals("Không kết nối được máy chủ.", text(R.id.pairing_status))
        screens.render(device().apply { pairingCode = "042917"; pairingCodeAgeMs = ScreenRules.PAIR_CODE_LIFETIME_MS })
        assertEquals("Mã đã hết hạn, đang lấy mã mới…", text(R.id.pairing_status))
    }

    @Test
    fun idleSaysNothingIsPublished() {
        screens.render(pairedIdle())
        assertTrue(shown(R.id.idle_root))
        assertFalse(shown(R.id.pairing_root))
        assertEquals("Chưa có lịch phát", text(R.id.idle_title))
        assertEquals("Đã kết nối máy chủ · báo về vừa xong", text(R.id.idle_status))
        screens.showInfo()
        assertTrue(text(R.id.info_text).contains("Lịch  Chưa phát hành lịch nào"))
        screens.render(pairedIdle().apply { receivedVersion = 3; sync = SyncStatus.DOWNLOADING })
        assertTrue(text(R.id.info_text).contains("Lịch  Chưa có · đang nhận v3"))
    }

    @Test
    fun idleShowsOfflineAndVersion() {
        screens.render(pairedIdle().apply { activeVersion = 7; planEmpty = false; lastContactAgoMs = 5 * 60_000L })
        assertEquals("Không có nội dung vào lúc này", text(R.id.idle_title))
        assertEquals("Mất kết nối máy chủ · lần cuối 5 phút trước · vẫn phát nội dung đã lưu · Lịch v7", text(R.id.idle_status))
    }

    @Test
    fun remoteFocusDoesNotGreyOutTheScreens() {
        // A TV box never leaves key navigation mode: the focused ScrollView must not get the grey highlight.
        assertFalse(root.findViewById<View>(R.id.idle_root).defaultFocusHighlightEnabled)
        assertFalse(root.findViewById<View>(R.id.pairing_root).defaultFocusHighlightEnabled)
    }

    @Test
    fun emptyLatestScheduleIsNotCalledMissing() {
        screens.render(pairedIdle().apply { activeVersion = 14; planEmpty = true })
        assertEquals("Lịch phát đang trống", text(R.id.idle_title))
        assertTrue(text(R.id.idle_detail).startsWith("Lịch mới nhất (v14) không có khung giờ nào cho Box này"))
    }

    @Test
    fun playingHidesBothScreens() {
        screens.render(pairedIdle().apply { playingCount = 2; playingIndex = 1; playingName = "intro.mp4" })
        assertFalse(shown(R.id.idle_root))
        assertFalse(shown(R.id.pairing_root))
    }

    @Test
    fun tapShowsInfoAndLongPressOpensTools() {
        screens.render(
            pairedIdle().apply {
                activeVersion = 7
                receivedVersion = 8
                playingCount = 3
                playingIndex = 2
                playingName = "khuyen-mai.mp4"
                source = PlaySource.BOX_SLOT
                sourceName = "Giờ trưa"
            },
        )
        screens.touch(root)
        root.performClick()
        assertTrue(screens.isInfoVisible)
        // Only the content fades; the opaque background keeps the last video frame hidden.
        assertEquals(PlayerScreens.DIMMED_ALPHA, root.findViewById<View>(R.id.idle_content).alpha, 0f)
        assertEquals(1f, root.findViewById<View>(R.id.idle_root).alpha, 0f)
        val info = text(R.id.info_text)
        assertTrue(info.contains("khuyen-mai.mp4 (mục 2/3) · lịch riêng “Giờ trưa”"))
        assertTrue(info.contains("Đang chạy v7 · máy chủ giao v8"))
        assertTrue(info.contains("3f2a"))
        assertTrue(info.contains("Tự bật  Chưa chắc chắn"))
        root.performClick()
        assertFalse(screens.isInfoVisible)
        assertEquals(1f, root.findViewById<View>(R.id.idle_content).alpha, 0f)
        root.performLongClick()
        assertEquals(1, toolsOpened)
    }

    @Test
    fun firstRunServerScreenCannotBeDismissed() {
        screens.showSetup("", false)
        assertTrue(screens.isSetupVisible)
        assertFalse(shown(R.id.setup_cancel))
        root.findViewById<EditText>(R.id.setup_url).setText("http://10.0.2.2:8879")
        root.findViewById<View>(R.id.setup_connect).performClick()
        assertEquals(listOf("http://10.0.2.2:8879"), submitted)
        screens.setupError("Sai địa chỉ")
        assertEquals("Sai địa chỉ", text(R.id.setup_error))
        assertTrue(screens.onBack())
        assertTrue(screens.isSetupVisible)
    }

    @Test
    fun changingServerCanBeCancelled() {
        screens.showSetup("http://192.168.1.20:8879", true)
        assertEquals("http://192.168.1.20:8879", text(R.id.setup_url))
        assertTrue(shown(R.id.setup_cancel))
        assertTrue(screens.onBack())
        assertFalse(screens.isSetupVisible)
        assertFalse(screens.onBack())
    }
}

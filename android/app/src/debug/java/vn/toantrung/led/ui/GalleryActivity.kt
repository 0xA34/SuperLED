package vn.toantrung.led.ui

import android.app.Activity
import android.os.Bundle
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import vn.toantrung.led.R
import vn.toantrung.led.protocol.SyncStatus

/** Offline previews only. No BoxRuntime, account, device storage or network. */
class GalleryActivity : Activity(), PlayerScreens.Actions {
    private lateinit var screens: PlayerScreens
    private var page = 0

    @Suppress("DEPRECATION")
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.decorView.systemUiVisibility = View.SYSTEM_UI_FLAG_FULLSCREEN or
            View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
        val root = FrameLayout(this)
        setContentView(root)
        screens = PlayerScreens(this, root, this)
        page = intent.getIntExtra("page", 0).coerceIn(0, 14)
        preview()
    }

    private fun preview() {
        screens.hideInfo()
        val sample = BoxStatus().apply {
            deviceName = getString(R.string.sample_name)
            server = getString(R.string.sample_server)
            sdk = "28"
            ip = "192.0.2.15"
            screenSize = "1920×1080"
            appVersion = "1.0.0"
            freeBytes = 1_288_490_189
            pairingCode = "042917"
            pairingCodeAgeMs = 28_000
            paired = page >= 4
            trustedNowMs = 1_765_526_400_000
            lastContactAgoMs = 3_000
            activeVersion = 0
            boxId = "DEMO"
            when (page) {
                1 -> pairingCode = ""
                2 -> pairingCodeAgeMs = ScreenRules.PAIR_CODE_LIFETIME_MS
                3 -> pairingProblem = getString(R.string.sample_error)
                5 -> trustedNowMs = null
                6 -> activeVersion = null
                7, 8, 9 -> {
                    receivedVersion = 7
                    sync = when (page) {
                        7 -> SyncStatus.DOWNLOADING
                        8 -> SyncStatus.WINDOW
                        else -> SyncStatus.ERROR
                    }
                    syncError = getString(R.string.sample_error)
                }
                10 -> activeVersion = 7
                11, 12 -> {
                    activeVersion = 7
                    planEmpty = false
                    lastContactAgoMs = 300_000
                    if (page == 11) playProblem = "demo.mp4"
                }
            }
        }
        screens.render(sample)
        if (page == 13) screens.showInfo()
        if (page == 14) screens.showSetup(sample.server, true)
    }

    override fun onKeyUp(keyCode: Int, event: KeyEvent): Boolean {
        if (!screens.isSetupVisible) {
            when (keyCode) {
                KeyEvent.KEYCODE_DPAD_RIGHT -> page = (page + 1) % 15
                KeyEvent.KEYCODE_DPAD_LEFT -> page = (page + 14) % 15
                KeyEvent.KEYCODE_INFO, KeyEvent.KEYCODE_DPAD_CENTER -> {
                    screens.toggleInfo()
                    return true
                }
                else -> return super.onKeyUp(keyCode, event)
            }
            preview()
            return true
        }
        return super.onKeyUp(keyCode, event)
    }

    override fun openTools() = screens.toggleInfo()

    override fun submitServer(url: String) = screens.setupError(getString(R.string.setup_invalid))
}

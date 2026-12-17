package vn.toantrung.led

import android.app.Activity
import android.app.AlertDialog
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.view.KeyEvent
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import androidx.media3.ui.AspectRatioFrameLayout
import androidx.media3.ui.PlayerView
import vn.toantrung.led.playback.BoxPlayer
import vn.toantrung.led.playback.PlayRecorder
import vn.toantrung.led.protocol.Config
import vn.toantrung.led.protocol.Manifest
import vn.toantrung.led.protocol.Meta
import vn.toantrung.led.scheduler.Scheduler
import vn.toantrung.led.scheduler.Selection
import vn.toantrung.led.scheduler.Source
import vn.toantrung.led.system.HomeApp
import vn.toantrung.led.ui.BoxStatus
import vn.toantrung.led.ui.PlaySource
import vn.toantrung.led.ui.PlayerScreens
import vn.toantrung.led.ui.ServerUrl
import vn.toantrung.led.ui.TestPattern

/**
 * The only screen. Twice a second it asks [Scheduler] what is due, hands that to [BoxPlayer] and
 * tells [PlayerScreens] what to draw over the video. The data comes from [BoxRuntime].
 */
class PlayerActivity : Activity(), PlayerScreens.Actions {
    private val handler = Handler(Looper.getMainLooper())
    private lateinit var runtime: BoxRuntime
    private lateinit var screens: PlayerScreens
    private lateinit var pattern: TestPattern
    private lateinit var player: BoxPlayer

    /** elapsedRealtime when the test pattern ends by itself, 0 when there is none. */
    private var testUntil = 0L
    private var pressedKey = -1
    private var appVersion = ""
    private var device = Meta("")
    private var isHomeApp = false
    private var deviceAt: Long? = null

    private val loop =
        object : Runnable {
            override fun run() {
                evaluate()
                handler.postDelayed(this, TICK_MS)
            }
        }

    @OptIn(UnstableApi::class)
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        runtime = BoxRuntime.get(this)
        val root = FrameLayout(this).apply { setBackgroundResource(R.color.led_black) }
        val video =
            PlayerView(this).apply {
                useController = false
                setKeepContentOnPlayerReset(true)
                resizeMode = AspectRatioFrameLayout.RESIZE_MODE_FIT
            }
        root.addView(video)
        // Idle, pairing and info screens go above the video, the test pattern above them.
        screens = PlayerScreens(this, root, this)
        screens.touch(video)
        pattern =
            TestPattern(this).apply {
                visibility = View.GONE
                setOnClickListener { stopTest() }
                // D-pad focus must never add a translucent highlight to the calibration colors.
                defaultFocusHighlightEnabled = false
                isFocusable = false
            }
        root.addView(pattern)
        setContentView(root)
        player =
            BoxPlayer(this, video, runtime.files, PlayRecorder(runtime.log, runtime.clock, SystemClock::elapsedRealtime), runtime.log)
        appVersion = packageManager.getPackageInfo(packageName, 0).versionName.orEmpty()
        runtime.start()
        if (runtime.server.isEmpty()) screens.showSetup("", false)
    }

    override fun onStart() {
        super.onStart()
        player.start()
        deviceAt = null
        handler.post(loop)
    }

    override fun onStop() {
        handler.removeCallbacksAndMessages(null)
        endTest()
        player.release()
        runtime.playing = ""
        runtime.playProblem = ""
        super.onStop()
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars() // dialogs and the keyboard bring them back
    }

    @Suppress("DEPRECATION") // the replacement needs Android 11
    private fun hideSystemBars() {
        window.decorView.systemUiVisibility =
            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_FULLSCREEN or
                View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or
                View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION or
                View.SYSTEM_UI_FLAG_LAYOUT_STABLE
    }

    private fun evaluate() {
        if (testUntil > 0) {
            // A notice or a new schedule waits for the end of the test (SRS VH-05).
            if (SystemClock.elapsedRealtime() < testUntil) return
            endTest()
        }
        val session = runtime.session.value
        player.show(
            if (session == null) {
                Selection.NONE
            } else {
                Scheduler.choose(
                    session.source.active.value,
                    session.source.notice.value,
                    session.boxId,
                    runtime.clock.nowMs(),
                ) {
                    runtime.files.fileFor(it) != null && player.playable(it)
                }
            },
        )
        runtime.playing = player.current?.file?.name.orEmpty()
        runtime.playProblem = player.problem
        screens.render(status(session))
    }

    /** Snapshot for the screens. */
    private fun status(session: BoxRuntime.Session?): BoxStatus {
        val s = BoxStatus()
        val elapsed = SystemClock.elapsedRealtime()
        if (deviceAt.let { it == null || elapsed - it > DEVICE_MS }) {
            device = runtime.device()
            isHomeApp = HomeApp.isDefault(this)
            deviceAt = elapsed
        }
        s.server = runtime.server
        s.deviceName = device.name
        s.ip = device.ip
        s.sdk = device.sdk
        s.screenSize = device.size
        s.appVersion = appVersion
        s.isHomeApp = isHomeApp
        s.freeBytes = runtime.freeBytes()
        s.paired = runtime.paired
        s.boxId = runtime.boxId
        val pairing = runtime.pairing.value
        s.pairingCode = pairing.code
        s.pairingCodeAgeMs = if (pairing.code.isEmpty()) 0 else elapsed - pairing.since
        s.pairingProblem = pairing.problem
        val now = runtime.clock.nowMs()
        s.trustedNowMs = now
        if (session == null) return s

        s.sync = session.info.status.value
        s.syncError = session.info.error.value
        s.receivedVersion = session.info.received.value
        s.lastContactAgoMs = session.info.lastContactMs.value?.let { at -> now?.let { maxOf(0, it - at) } }
        val active = session.source.active.value
        s.activeVersion = active?.version
        s.planEmpty = active.isEmpty()
        s.playProblem = player.problem
        active?.let { s.zone = it.config.zone }
        showPlaying(s)
        return s
    }

    private fun Manifest?.isEmpty() = this == null || plan.slots.isEmpty() && plan.fallback.isEmpty()

    private fun showPlaying(s: BoxStatus) {
        val selection = player.selection
        val clip = player.current ?: return
        s.playingCount = selection.clips.size
        s.playingIndex = selection.clips.indexOf(clip) + 1
        s.playingName = clip.file.name
        when (val source = selection.source) {
            is Source.Urgent -> {
                s.source = PlaySource.NOTICE
                s.noticeUntilMs = source.notice.until
            }
            is Source.Scheduled -> {
                s.source = if (source.slot.box.isEmpty()) PlaySource.UNIT_SLOT else PlaySource.BOX_SLOT
                s.sourceName = source.slot.name
            }
            Source.Fallback, Source.None -> s.source = PlaySource.FALLBACK
        }
    }

    // Tools

    override fun openTools() {
        val tools =
            listOf<Pair<Int, () -> Unit>>(
                R.string.tool_info to screens::showInfo,
                R.string.tool_resume to {},
                R.string.tool_red to { startTest(TestPattern.Kind.RED) },
                R.string.tool_green to { startTest(TestPattern.Kind.GREEN) },
                R.string.tool_blue to { startTest(TestPattern.Kind.BLUE) },
                R.string.tool_grid to { startTest(TestPattern.Kind.GRID) },
                R.string.tool_home to ::chooseHome,
                R.string.tool_server to { screens.showSetup(runtime.server, runtime.server.isNotEmpty()) },
            )
        val rows = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(this).apply {
            isFocusable = false
            addView(rows)
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle(R.string.tools_title)
            .setView(scroll)
            .create()
        for ((label, action) in tools) {
            val button = layoutInflater.inflate(R.layout.ui_tool_row, rows, false) as Button
            button.setText(label)
            button.setOnClickListener {
                dialog.dismiss()
                action()
            }
            rows.addView(button)
        }
        dialog.show()
        rows.getChildAt(0).apply {
            isFocusableInTouchMode = true
            requestFocus()
        }
    }

    private fun chooseHome() {
        if (!HomeApp.choose(this)) Toast.makeText(this, R.string.home_unavailable, Toast.LENGTH_LONG).show()
    }

    private fun startTest(kind: TestPattern.Kind) {
        player.hold()
        runtime.playing = ""
        screens.hideInfo()
        testUntil = SystemClock.elapsedRealtime() + TEST_MS
        pattern.show(kind, runtime.session.value?.source?.active?.value?.config ?: Config())
    }

    private fun stopTest() {
        endTest()
        evaluate()
    }

    private fun endTest() {
        if (testUntil == 0L) return
        testUntil = 0
        pattern.visibility = View.GONE
        player.resume()
    }

    // Server address

    override fun submitServer(url: String) {
        val clean = ServerUrl.clean(url, allowHttp = packageName.endsWith(".pilot"))
        if (clean == null) {
            screens.setupError(getString(R.string.setup_invalid))
            return
        }
        if (runtime.server.isEmpty() || runtime.server == clean) return connect(clean)
        val dialog = AlertDialog.Builder(this)
            .setMessage(R.string.setup_change_warning)
            .setNegativeButton(R.string.setup_keep, null)
            .setPositiveButton(R.string.setup_change) { _, _ -> connect(clean) }
            .show()
        val keep = dialog.getButton(AlertDialog.BUTTON_NEGATIVE)
        for (button in listOf(keep, dialog.getButton(AlertDialog.BUTTON_POSITIVE))) {
            button.setTextAppearance(R.style.LedAction)
            button.isAllCaps = false
            button.setBackgroundResource(R.drawable.control_menu)
            button.foreground = getDrawable(R.drawable.focus_selector)
            button.minimumHeight = resources.getDimensionPixelSize(R.dimen.button_height)
        }
        keep.isFocusableInTouchMode = true
        keep.requestFocus()
    }

    private fun connect(url: String) {
        screens.hideSetup()
        runtime.connect(url)
    }

    // Remote control

    override fun onKeyDown(code: Int, event: KeyEvent): Boolean {
        if (testUntil == 0L && (code == KeyEvent.KEYCODE_DPAD_UP || code == KeyEvent.KEYCODE_DPAD_DOWN) &&
            screens.scroll(event)
        ) return true
        // Remember keys pressed outside the server screen, so the Enter that submits the address
        // does not open the tools when it is released.
        if (!screens.isSetupVisible) pressedKey = code
        return super.onKeyDown(code, event)
    }

    override fun onKeyUp(code: Int, event: KeyEvent): Boolean {
        val ours = code == pressedKey
        pressedKey = -1
        if (!ours || screens.isSetupVisible) return super.onKeyUp(code, event)
        when {
            code == KeyEvent.KEYCODE_BACK -> return super.onKeyUp(code, event)
            testUntil > 0 -> stopTest()
            code == KeyEvent.KEYCODE_INFO -> screens.toggleInfo()
            code == KeyEvent.KEYCODE_MENU || code == KeyEvent.KEYCODE_DPAD_CENTER || code == KeyEvent.KEYCODE_ENTER -> openTools()
            else -> return super.onKeyUp(code, event)
        }
        return true
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (testUntil > 0) stopTest() else if (!screens.onBack()) openTools()
    }

    private companion object {
        /** How late a schedule change, an expiry or the end of a notice can be. */
        const val TICK_MS = 500L
        const val DEVICE_MS = 10_000L
        const val TEST_MS = 60_000L
    }
}

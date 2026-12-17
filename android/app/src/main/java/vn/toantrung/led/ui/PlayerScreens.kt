package vn.toantrung.led.ui

import android.animation.ValueAnimator
import android.app.Activity
import android.graphics.Typeface
import android.text.SpannableStringBuilder
import android.text.Spanned
import android.text.style.ForegroundColorSpan
import android.text.style.StyleSpan
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.ViewGroup
import android.view.animation.PathInterpolator
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import vn.toantrung.led.R
import vn.toantrung.led.protocol.SyncStatus

/**
 * The screens drawn over the player: server address, pairing code, idle screen and info panel.
 *
 * PlayerActivity keeps playback, sync and the test patterns. It builds a [BoxStatus] on every
 * frame and calls [render]; this class only decides what to show and how to show it.
 * Views are added to [root] above the video surface, in this order: idle, pairing, info.
 * The server screen is added on top the first time it is shown.
 */
class PlayerScreens(
    private val activity: Activity,
    private val root: FrameLayout,
    private val actions: Actions,
) {
    interface Actions {
        /** Long press on the screen. */
        fun openTools()

        /** "Kết nối" on the server screen. The activity checks [url], then calls [setupError] or [hideSetup]. */
        fun submitServer(url: String)
    }

    private val inflater = LayoutInflater.from(activity)
    private val idle: View = inflater.inflate(R.layout.ui_idle, root, false)
    private val pairing: View = inflater.inflate(R.layout.ui_pairing, root, false)
    private val info: View = inflater.inflate(R.layout.ui_info, root, false)
    private var setup: View? = null
    private var setupCancelable = false
    private var last: BoxStatus? = null
    private val autoHide = Runnable { hideInfo() }

    private val vi = Locale.forLanguageTag("vi-VN")
    private val clockFormat = DateTimeFormatter.ofPattern("HH:mm", vi)
    private val dateFormat = DateTimeFormatter.ofPattern("EEEE, dd/MM/yyyy", vi)
    private val timeFormat = DateTimeFormatter.ofPattern("HH:mm:ss dd/MM", vi)
    private val shortFormat = DateTimeFormatter.ofPattern("HH:mm dd/MM", vi)

    init {
        for (v in listOf(idle, pairing, info)) {
            v.visibility = View.GONE
            // ScrollView enables focus in its constructor even with focusable=false in XML.
            v.isFocusable = false
            root.addView(v)
        }
        root.addOnLayoutChangeListener { _, l, t, r, b, oldL, oldT, oldR, oldB ->
            if (r - l != oldR - oldL || b - t != oldB - oldT) fitScreens()
        }
        fitScreens()
        touch(idle.findViewById(R.id.idle_content))
        touch(pairing.findViewById(R.id.pairing_content))
        info.setOnClickListener { hideInfo() }
        info.setOnLongClickListener {
            actions.openTools()
            true
        }
        info.isFocusable = false
    }

    val isSetupVisible: Boolean
        get() = setup?.visibility == View.VISIBLE

    val isInfoVisible: Boolean
        get() = info.visibility == View.VISIBLE

    /**
     * Tap toggles the info panel, long press opens the tools. The view stays unfocusable so that
     * OK and Menu on a remote still reach the activity.
     */
    fun touch(v: View) {
        v.setOnClickListener { toggleInfo() }
        v.setOnLongClickListener {
            actions.openTools()
            true
        }
        v.isFocusable = false
    }

    fun scroll(event: KeyEvent): Boolean {
        if (isSetupVisible || isInfoVisible) return false
        val screen = when {
            pairing.visibility == View.VISIBLE -> pairing
            idle.visibility == View.VISIBLE -> idle
            else -> return false
        }
        return (screen as ScrollView).executeKeyEvent(event)
    }

    fun render(s: BoxStatus) {
        last = s
        when (ScreenRules.screen(s)) {
            Screen.PAIRING -> {
                show(pairing)
                renderPairing(s)
            }
            Screen.IDLE -> {
                show(idle)
                renderIdle(s)
            }
            Screen.PLAYING -> show(null)
        }
        if (isInfoVisible) renderInfo(s)
    }

    private val easing = PathInterpolator(0.2f, 0f, 0f, 1f)

    private fun enter(view: View, duration: Int) {
        if (!ValueAnimator.areAnimatorsEnabled()) return
        view.animate().cancel()
        view.alpha = DIMMED_ALPHA
        view.animate().alpha(1f).setDuration(activity.resources.getInteger(duration).toLong()).setInterpolator(easing).start()
    }

    private fun show(screen: View?) {
        val changed = screen != null && screen.visibility != View.VISIBLE
        if (screen != null && screen.visibility != View.VISIBLE && !isInfoVisible && !isSetupVisible) {
            enter(if (screen === pairing) pairing.findViewById(R.id.pairing_columns) else idle.findViewById(R.id.idle_title),
                R.integer.motion_enter)
        }
        pairing.visibility = if (screen === pairing) View.VISIBLE else View.GONE
        idle.visibility = if (screen === idle) View.VISIBLE else View.GONE
        if (changed) fitScreens()
    }

    // Pairing

    private fun renderPairing(s: BoxStatus) {
        val showCode = ScreenRules.showCode(s)
        text(pairing, R.id.pairing_code, if (showCode) ScreenRules.groupCode(s.pairingCode) else str(R.string.pair_placeholder))
        text(
            pairing,
            R.id.pairing_countdown,
            if (showCode) str(R.string.pair_valid_for, ScreenRules.minutesSeconds(ScreenRules.codeRemainingMs(s))) else "",
        )
        val status = pairing.findViewById<TextView>(R.id.pairing_status)
        set(
            status,
            when {
                s.pairingProblem.isNotEmpty() -> s.pairingProblem
                !ScreenRules.isCode(s.pairingCode) -> str(R.string.pair_requesting)
                !showCode -> str(R.string.pair_expired)
                else -> str(R.string.pair_waiting)
            },
        )
        when {
            s.pairingProblem.isNotEmpty() -> badge(status, R.drawable.ic_error, R.color.status_error, R.color.status_danger_bg)
            !ScreenRules.isCode(s.pairingCode) -> badge(status, R.drawable.ic_hourglass, R.color.status_info_fg, R.color.status_info_bg)
            !showCode -> badge(status, R.drawable.ic_error, R.color.status_error, R.color.status_danger_bg)
            else -> badge(status, R.drawable.ic_clock, R.color.status_warn_fg, R.color.status_warn_bg)
        }
        text(
            pairing,
            R.id.pairing_details,
            rows(
                R.string.label_device to s.deviceName,
                R.string.label_ip to s.ip,
                R.string.label_sdk to s.sdk,
                R.string.label_screen to s.screenSize,
                R.string.label_server to s.server,
            ),
        )
    }

    private fun px(id: Int) = activity.resources.getDimensionPixelSize(id)

    private fun safe(size: Int) = kotlin.math.ceil(activity.resources.getFraction(R.fraction.safe_edge, size, size)).toInt()

    private fun View.sizeText(id: Int, size: Int) =
        findViewById<TextView>(id).setTextSize(TypedValue.COMPLEX_UNIT_PX, px(size).toFloat())

    private fun fitBrand(header: View, compact: Boolean) {
        header.visibility = View.VISIBLE
        header.findViewById<View>(R.id.brand_logo).apply {
            layoutParams = layoutParams.apply {
                width = px(if (compact) R.dimen.brand_compact else R.dimen.brand_size)
                height = width
            }
        }
    }

    private fun fitScreens() {
        if (root.width == 0 || root.height == 0) return
        val x = safe(root.width)
        val y = safe(root.height)
        for (screen in listOf(idle, pairing)) screen.setPadding(x, y, x, y)
        val width = root.width - x * 2
        val height = root.height - y * 2
        val short = ScreenRules.compact(root.height / activity.resources.displayMetrics.density)
        val wide = ScreenRules.sideBySide(width, height) &&
            width >= px(if (short) R.dimen.pair_column_compact else R.dimen.column_min) * 2
        val banner = wide && width >= height * 3
        val small = short || width < px(R.dimen.form_max)
        val gap = px(if (small) R.dimen.space_2 else R.dimen.space_4)
        val columns = pairing.findViewById<LinearLayout>(R.id.pairing_columns)
        val help = pairing.findViewById<View>(R.id.pair_help)
        val summary = pairing.findViewById<LinearLayout>(R.id.pair_summary)
        val host = if (banner) columns else summary
        if (help.parent !== host) {
            (help.parent as ViewGroup).removeView(help)
            host.addView(help)
        }
        if (!banner) help.layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT,
        ).apply { topMargin = gap }
        columns.orientation = if (wide) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
        (columns.layoutParams as LinearLayout.LayoutParams).apply {
            topMargin = if (banner) 0 else gap
            bottomMargin = topMargin
        }
        for (i in 0 until columns.childCount) {
            val weight = when {
                !wide -> 0f
                banner -> if (i == 0) 0.4f else 0.3f
                i == 0 -> 0.56f
                else -> 0.44f
            }
            columns.getChildAt(i).layoutParams = LinearLayout.LayoutParams(
                if (wide) 0 else ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT, weight,
            ).apply {
                if (i > 0) {
                    if (wide) marginStart = gap * 2 else topMargin = gap
                }
                gravity = Gravity.CENTER_VERTICAL
            }
        }
        fitBrand(pairing.findViewById(R.id.pair_brand), small)
        val code = pairing.findViewById<TextView>(R.id.pairing_code)
        code.layoutParams = code.layoutParams.apply { this.height = px(if (small) R.dimen.code_short else R.dimen.code_height) }
        pairing.sizeText(R.id.pairing_details, if (small) R.dimen.type_small else R.dimen.type_data)
        pairing.sizeText(R.id.pairing_status, if (small) R.dimen.type_hint else R.dimen.type_body)
        pairing.sizeText(R.id.pair_steps_text, if (small) R.dimen.type_small else R.dimen.type_hint)
        summary.setPadding(gap, gap, gap, gap)
        idle.findViewById<View>(R.id.idle_logo).apply {
            visibility = View.VISIBLE
            layoutParams = layoutParams.apply {
                this.width = px(if (small) R.dimen.brand_compact else R.dimen.brand_size)
                this.height = this.width
            }
        }
        idle.findViewById<View>(R.id.idle_brand).visibility = View.VISIBLE
        idle.findViewById<LinearLayout>(R.id.idle_time).orientation =
            if (short && wide) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
        idle.sizeText(R.id.idle_title, if (small) R.dimen.type_compact_title else R.dimen.type_reason)
        idle.sizeText(R.id.idle_detail, if (small) R.dimen.type_data else R.dimen.type_body)
        idle.sizeText(R.id.idle_status, if (small) R.dimen.type_small else R.dimen.type_data)
        idle.sizeText(R.id.idle_clock, if (small) R.dimen.type_action else R.dimen.type_title)
        info.layoutParams = (info.layoutParams as FrameLayout.LayoutParams).apply {
            setMargins(x, y, x, y)
        }
        info.setPadding(gap, gap, gap, gap)
        info.sizeText(R.id.info_footer, if (small) R.dimen.type_small else R.dimen.type_hint)
        setup?.let(::fitForm)
    }

    private fun badge(view: TextView, icon: Int, foreground: Int, background: Int) {
        if (view.tag == icon) return
        if (view.tag != null) enter(view, R.integer.motion_fast)
        view.tag = icon
        view.setTextColor(color(foreground))
        view.setCompoundDrawablesRelativeWithIntrinsicBounds(
            activity.getDrawable(icon)?.mutate()?.apply { setTint(color(foreground)) }, null, null, null,
        )
        view.setBackgroundResource(R.drawable.bg_status)
        view.background.mutate().setTint(color(background))
    }

    // Idle

    private fun renderIdle(s: BoxStatus) {
        val now = Instant.ofEpochMilli(s.trustedNowMs ?: System.currentTimeMillis()).atZone(zoneOf(s.zone))
        text(idle, R.id.idle_clock, clockFormat.format(now))
        text(idle, R.id.idle_date, dateFormat.format(now).replaceFirstChar { it.titlecase(vi) })
        val reason = ScreenRules.idleReason(s)
        val (title, detail) =
            when (reason) {
                IdleReason.NO_CLOCK -> str(R.string.idle_no_clock_title) to str(R.string.idle_no_clock_detail)
                IdleReason.LOADING -> str(R.string.idle_loading_title) to str(R.string.idle_loading_detail)
                IdleReason.DOWNLOADING -> str(R.string.idle_downloading_title) to str(R.string.idle_downloading_detail)
                IdleReason.WINDOW -> str(R.string.idle_window_title) to str(R.string.idle_window_detail)
                IdleReason.ERROR -> str(R.string.idle_error_title) to str(R.string.idle_error_detail, errorText(s))
                IdleReason.NO_SCHEDULE -> str(R.string.idle_no_schedule_title) to str(R.string.idle_no_schedule_detail)
                IdleReason.EMPTY_SCHEDULE ->
                    str(R.string.idle_empty_schedule_title) to str(R.string.idle_empty_schedule_detail, s.activeVersion ?: 0L)
                IdleReason.UNPLAYABLE -> str(R.string.idle_unplayable_title) to str(R.string.idle_unplayable_detail, s.playProblem)
                IdleReason.NOTHING_NOW -> str(R.string.idle_nothing_now_title) to str(R.string.idle_nothing_now_detail)
            }
        text(idle, R.id.idle_title, title)
        text(idle, R.id.idle_detail, detail)
        val (line, online) = connection(s)
        val version = s.activeVersion
        text(idle, R.id.idle_status, if (version != null && version > 0) str(R.string.status_with_version, line, str(R.string.status_version, version)) else line)
        val signal = idle.findViewById<View>(R.id.idle_dot)
        if (signal.tag != online) {
            signal.tag = online
            signal.setBackgroundResource(if (online) R.drawable.ic_wifi else R.drawable.ic_offline)
            signal.background.mutate().setTint(color(if (online) R.color.status_ok else R.color.status_idle_fg))
        }
        val heading = idle.findViewById<TextView>(R.id.idle_title)
        if (heading.tag != reason) {
            heading.tag = reason
            val (icon, tint) = when (reason) {
                IdleReason.ERROR, IdleReason.UNPLAYABLE -> R.drawable.ic_error to R.color.status_error
                IdleReason.WINDOW -> R.drawable.ic_clock to R.color.status_warn_fg
                IdleReason.DOWNLOADING, IdleReason.LOADING -> R.drawable.ic_download to R.color.status_info_fg
                IdleReason.NO_CLOCK -> R.drawable.ic_clock to R.color.status_info_fg
                else -> R.drawable.ic_calendar to R.color.status_idle_fg
            }
            heading.setCompoundDrawablesRelativeWithIntrinsicBounds(
                activity.getDrawable(icon)?.mutate()?.apply { setTint(color(tint)) }, null, null, null,
            )
        }
    }

    private fun connection(s: BoxStatus): Pair<String, Boolean> {
        val ago = s.lastContactAgoMs ?: return str(R.string.status_never) to false
        val online = ScreenRules.online(s)
        return str(if (online) R.string.status_online else R.string.status_offline, agoText(ago)) to online
    }

    // Info panel

    fun toggleInfo() {
        if (isInfoVisible) hideInfo() else showInfo()
    }

    fun showInfo() {
        last?.let { renderInfo(it) }
        if (!isInfoVisible) enter(info, R.integer.motion_fast)
        info.visibility = View.VISIBLE
        dimBehindInfo(true)
        info.removeCallbacks(autoHide)
        info.postDelayed(autoHide, INFO_VISIBLE_MS)
    }

    /** Returns true if the panel was open. */
    fun hideInfo(): Boolean {
        val wasOpen = isInfoVisible
        info.removeCallbacks(autoHide)
        info.animate().cancel()
        info.alpha = 1f
        info.visibility = View.GONE
        dimBehindInfo(false)
        return wasOpen
    }

    /**
     * Fade the idle and pairing content behind the panel so its text stands out. Only the content
     * fades: the screens' own backgrounds stay opaque, otherwise the last video frame left on the
     * player's surface shows through. Video that is playing is left alone.
     */
    private fun dimBehindInfo(open: Boolean) {
        val alpha = if (open) DIMMED_ALPHA else 1f
        idle.findViewById<View>(R.id.idle_content).alpha = alpha
        pairing.findViewById<View>(R.id.pairing_content).alpha = alpha
    }

    private fun renderInfo(s: BoxStatus) {
        val ago = s.lastContactAgoMs
        val connection =
            when {
                ago == null -> str(R.string.info_never)
                ScreenRules.online(s) -> str(R.string.info_online, agoText(ago))
                else -> str(R.string.info_offline, agoText(ago))
            }
        val sync =
            when (s.sync) {
                SyncStatus.WAITING -> str(R.string.sync_waiting)
                SyncStatus.DOWNLOADING -> str(R.string.sync_downloading)
                SyncStatus.WINDOW -> str(R.string.sync_window)
                SyncStatus.ERROR -> str(R.string.sync_error, errorText(s))
                SyncStatus.READY -> str(R.string.sync_ready)
            }
        val active = s.activeVersion
        val schedule =
            when {
                // Version 0 is what the server hands out before anything has been published.
                (active == null || active == 0L) && s.receivedVersion > 0 -> str(R.string.info_schedule_incoming, s.receivedVersion)
                active == null || active == 0L -> str(R.string.info_schedule_none)
                s.receivedVersion > 0 && s.receivedVersion != active -> str(R.string.info_schedule_both, active, s.receivedVersion)
                else -> str(R.string.info_schedule_active, active)
            }
        val playing =
            if (s.playingCount > 0) {
                str(R.string.info_playing, s.playingName, s.playingIndex, s.playingCount, sourceText(s))
            } else {
                str(R.string.info_idle)
            }
        val zone = zoneOf(s.zone)
        val time =
            s.trustedNowMs?.let { str(R.string.info_time, timeFormat.format(Instant.ofEpochMilli(it).atZone(zone)), zone.id) }
                ?: str(R.string.info_no_time)
        text(
            info,
            R.id.info_text,
            rows(
                R.string.label_connection to connection,
                R.string.label_sync to sync,
                R.string.label_schedule to schedule,
                R.string.label_playing to playing,
                R.string.label_device to str(R.string.info_device, s.deviceName, s.sdk, s.ip, s.screenSize),
                R.string.label_server to s.server,
                R.string.label_box_id to if (s.paired) s.boxId else str(R.string.info_not_paired),
                R.string.label_server_time to time,
                R.string.label_storage to ScreenRules.bytes(s.freeBytes),
                R.string.label_autostart to str(if (s.isHomeApp) R.string.info_home_yes else R.string.info_home_no),
                R.string.label_app to s.appVersion,
            ),
        )
    }

    private fun sourceText(s: BoxStatus): String =
        when (s.source) {
            PlaySource.NOTICE ->
                str(R.string.source_notice, shortFormat.format(Instant.ofEpochMilli(s.noticeUntilMs).atZone(zoneOf(s.zone))))
            PlaySource.BOX_SLOT -> str(R.string.source_box, s.sourceName)
            PlaySource.UNIT_SLOT -> str(R.string.source_unit, s.sourceName)
            PlaySource.FALLBACK -> str(R.string.source_fallback)
        }

    // Server address

    fun showSetup(current: String, cancelable: Boolean) {
        val v = setup ?: inflater.inflate(R.layout.ui_setup, root, false).also { buildSetup(it) }
        setup = v
        if (v.parent == null) root.addView(v) else v.bringToFront()
        setupCancelable = cancelable
        hideInfo()
        val input = v.findViewById<EditText>(R.id.setup_url)
        input.setText(current)
        input.setSelection(input.text.length)
        v.findViewById<View>(R.id.setup_error).visibility = View.GONE
        v.findViewById<View>(R.id.setup_cancel).visibility = if (cancelable) View.VISIBLE else View.GONE
        v.visibility = View.VISIBLE
        root.post {
            fitForm(v)
            input.requestFocus()
            keyboard(input, true)
        }
    }

    private fun buildSetup(v: View) {
        val input = v.findViewById<EditText>(R.id.setup_url)
        v.findViewById<View>(R.id.setup_connect).setOnClickListener { actions.submitServer(input.text.toString()) }
        v.findViewById<View>(R.id.setup_cancel).setOnClickListener { hideSetup() }
        input.setOnEditorActionListener { _, id, event ->
            val enter = event != null && event.keyCode == KeyEvent.KEYCODE_ENTER && event.action == KeyEvent.ACTION_DOWN
            if (id == EditorInfo.IME_ACTION_GO || id == EditorInfo.IME_ACTION_DONE || enter) {
                actions.submitServer(input.text.toString())
                true
            } else {
                false
            }
        }
    }

    private fun fitForm(v: View) {
        if (root.width == 0 || root.height == 0) return
        val form = v.findViewById<LinearLayout>(R.id.setup_form)
        val safeX = safe(root.width)
        val safeY = safe(root.height)
        val compact = ScreenRules.compact(root.height / activity.resources.displayMetrics.density)
        val split = compact && root.width - safeX * 2 >= px(R.dimen.form_column) * 2
        val small = compact || root.width - safeX * 2 < px(R.dimen.form_max)
        val max = px(R.dimen.form_max) * if (split) 2 else 1
        val side = maxOf(safeX, (root.width - max) / 2)
        v.setPadding(side, safeY, side, safeY)
        form.orientation = if (split) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
        for (i in 0 until form.childCount) {
            form.getChildAt(i).layoutParams = LinearLayout.LayoutParams(
                if (split) 0 else ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT,
                if (split) 1f else 0f,
            ).apply {
                if (i > 0) {
                    if (split) marginStart = px(R.dimen.space_6) else topMargin = px(R.dimen.space_4)
                }
            }
        }
        fitBrand(v.findViewById(R.id.setup_brand), small)
        v.sizeText(R.id.setup_heading, if (small) R.dimen.type_section else R.dimen.type_title)
        v.sizeText(R.id.setup_explanation, if (small) R.dimen.type_hint else R.dimen.type_body)
        v.sizeText(R.id.setup_examples, if (small) R.dimen.type_small else R.dimen.type_hint)
        for (id in listOf(R.id.setup_url, R.id.setup_cancel, R.id.setup_connect)) {
            v.sizeText(id, if (small) R.dimen.type_data else R.dimen.type_action)
        }
    }

    fun setupError(message: String) {
        val error = setup?.findViewById<TextView>(R.id.setup_error) ?: return
        error.text = message
        error.visibility = View.VISIBLE
    }

    fun hideSetup() {
        val v = setup ?: return
        keyboard(v.findViewById(R.id.setup_url), false)
        v.visibility = View.GONE
    }

    /**
     * Back key. Closes the server screen when a server is already set (on first run there is
     * nothing to go back to), otherwise the info panel. Returns true if it handled the key.
     */
    fun onBack(): Boolean {
        if (isSetupVisible) {
            if (setupCancelable) hideSetup()
            return true
        }
        return hideInfo()
    }

    // Helpers

    private fun keyboard(input: View, show: Boolean) {
        val imm = activity.getSystemService(InputMethodManager::class.java) ?: return
        if (show) imm.showSoftInput(input, InputMethodManager.SHOW_IMPLICIT) else imm.hideSoftInputFromWindow(input.windowToken, 0)
    }

    private fun errorText(s: BoxStatus): String = s.syncError.trim().trimEnd('.').ifEmpty { str(R.string.idle_error_unknown) }

    private fun agoText(ms: Long): String {
        val (unit, n) = ScreenRules.ago(ms)
        return when (unit) {
            AgoUnit.NOW -> str(R.string.ago_now)
            AgoUnit.SECONDS -> plural(R.plurals.ago_seconds, n)
            AgoUnit.MINUTES -> plural(R.plurals.ago_minutes, n)
            AgoUnit.HOURS -> plural(R.plurals.ago_hours, n)
            AgoUnit.DAYS -> plural(R.plurals.ago_days, n)
        }
    }

    /** "Label  value" lines, label dimmed and value bold. */
    private fun rows(vararg rows: Pair<Int, String>): CharSequence {
        val out = SpannableStringBuilder()
        val dim = color(R.color.text_secondary)
        for ((label, value) in rows) {
            if (out.isNotEmpty()) {
                out.append('\n')
                if (label == R.string.label_device || label == R.string.label_storage) out.append('\n')
            }
            val start = out.length
            out.append(str(label)).append(str(R.string.row_space))
            out.setSpan(ForegroundColorSpan(dim), start, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
            val valueStart = out.length
            out.append(value.ifBlank { str(R.string.row_empty) })
            out.setSpan(StyleSpan(Typeface.BOLD), valueStart, out.length, Spanned.SPAN_EXCLUSIVE_EXCLUSIVE)
        }
        return out
    }

    private fun zoneOf(id: String): ZoneId = runCatching { ZoneId.of(id) }.getOrElse { ZoneId.of(BoxStatus.DEFAULT_ZONE) }

    private fun text(parent: View, id: Int, value: CharSequence) = set(parent.findViewById(id), value)

    /** Skips identical text, since render runs about twice a second. */
    private fun set(view: TextView, value: CharSequence) {
        if (view.text.toString() != value.toString()) view.text = value
    }

    private fun str(id: Int, vararg args: Any): String = activity.getString(id, *args)

    private fun plural(id: Int, n: Long): String =
        activity.resources.getQuantityString(id, n.coerceAtMost(Int.MAX_VALUE.toLong()).toInt(), n)

    private fun color(id: Int): Int = activity.getColor(id)

    companion object {
        const val INFO_VISIBLE_MS = 15_000L
        const val DIMMED_ALPHA = 0.3f
    }
}

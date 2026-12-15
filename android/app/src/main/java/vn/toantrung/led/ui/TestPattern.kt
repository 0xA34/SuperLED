package vn.toantrung.led.ui

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.View
import kotlin.math.max
import kotlin.math.min
import vn.toantrung.led.protocol.Config

/**
 * Test patterns for the LED wall (NT-08): red, green, blue, or a grid with a circle and numbered
 * corners. Drawn on the unit's canvas and clipped to the LED area (X, Y, W, H), where the server
 * also places the real content, so it works offline and shows exactly what the wall will show.
 */
class TestPattern(context: Context) : View(context) {
    enum class Kind {
        RED,
        GREEN,
        BLUE,
        GRID,
    }

    private var kind = Kind.GRID
    private var config = Config()
    private val paint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE }

    fun show(kind: Kind, config: Config) {
        this.kind = kind
        this.config = config
        visibility = VISIBLE
        invalidate()
    }

    override fun onDraw(canvas: Canvas) {
        canvas.drawColor(Color.BLACK)
        val c = config
        val scale = min(width.toFloat() / c.width, height.toFloat() / c.height)
        canvas.translate((width - c.width * scale) / 2, (height - c.height * scale) / 2)
        canvas.scale(scale, scale)
        canvas.translate(c.x.toFloat(), c.y.toFloat())
        canvas.clipRect(0, 0, c.w, c.h)
        when (kind) {
            Kind.RED -> canvas.drawColor(Color.RED)
            Kind.GREEN -> canvas.drawColor(Color.GREEN)
            Kind.BLUE -> canvas.drawColor(Color.BLUE)
            Kind.GRID -> grid(canvas, c.w.toFloat(), c.h.toFloat())
        }
    }

    private fun grid(canvas: Canvas, w: Float, h: Float) {
        val step = max(10f, min(w, h) / 8)
        paint.style = Paint.Style.STROKE
        paint.strokeWidth = 2f
        var at = 0f
        while (at <= max(w, h)) {
            if (at <= w) canvas.drawLine(at, 0f, at, h, paint)
            if (at <= h) canvas.drawLine(0f, at, w, at, paint)
            at += step
        }
        canvas.drawCircle(w / 2, h / 2, min(w, h) * 0.38f, paint)
        paint.style = Paint.Style.FILL
        val text = max(14f, step * 0.65f)
        paint.textSize = text
        canvas.drawText("1", 4f, text, paint)
        canvas.drawText("2", w - text, text, paint)
        canvas.drawText("3", w - text, h - 4, paint)
        canvas.drawText("4", 4f, h - 4, paint)
    }
}

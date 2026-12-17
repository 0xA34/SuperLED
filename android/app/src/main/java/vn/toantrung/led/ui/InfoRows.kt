package vn.toantrung.led.ui

import android.content.Context
import android.graphics.Canvas
import android.text.StaticLayout
import android.text.TextPaint
import android.util.AttributeSet
import android.widget.TextView
import vn.toantrung.led.R

/** Keep one accessible text value, flowing its three groups into columns only when needed. */
class InfoRows(context: Context, attrs: AttributeSet) : TextView(context, attrs) {
    private data class Block(val x: Int, val y: Int, val layout: StaticLayout)

    private val blocks = mutableListOf<Block>()
    private val gap = resources.getDimensionPixelSize(R.dimen.space_3)
    private val columnMin = resources.getDimensionPixelSize(R.dimen.column_min)
    private val singleMax = resources.getDimensionPixelSize(R.dimen.info_max)

    override fun onMeasure(widthMeasureSpec: Int, heightMeasureSpec: Int) {
        super.onMeasure(widthMeasureSpec, heightMeasureSpec)
        val width = MeasureSpec.getSize(widthMeasureSpec)
        val height = MeasureSpec.getSize(heightMeasureSpec)
        val groups = text.splitGroups()
        val columns = (width / columnMin).coerceIn(1, groups.size)
        val ink = TextPaint(paint).apply { color = currentTextColor }
        val minimum = resources.getDimension(R.dimen.type_small)
        val step = resources.getDimension(R.dimen.type_code_step)
        while (true) {
            for (count in 1..columns) {
                blocks.clear()
                val available = if (count == 1) minOf(width, singleMax) else width
                val column = maxOf(1, (available - gap * (count - 1)) / count)
                val bottoms = IntArray(count)
                groups.forEachIndexed { index, group ->
                    val col = index % count
                    val layout = StaticLayout.Builder.obtain(group, 0, group.length, ink, column)
                        .setLineSpacing(0f, 1.05f)
                        .build()
                    blocks += Block(col * (column + gap), bottoms[col], layout)
                    bottoms[col] += layout.height + gap
                }
                val needed = bottoms.max() - gap
                if (needed <= height || (count == columns && ink.textSize <= minimum)) {
                    setMeasuredDimension(available, minOf(needed, height))
                    return
                }
            }
            ink.textSize = maxOf(minimum, ink.textSize - step)
        }
    }

    private fun CharSequence.splitGroups(): List<CharSequence> {
        val result = mutableListOf<CharSequence>()
        var start = 0
        while (true) {
            val end = indexOf("\n\n", start)
            if (end < 0) break
            result += subSequence(start, end)
            start = end + 2
        }
        result += subSequence(start, length)
        return result
    }

    override fun onDraw(canvas: Canvas) {
        for (block in blocks) {
            canvas.save()
            canvas.translate(block.x.toFloat(), block.y.toFloat())
            block.layout.draw(canvas)
            canvas.restore()
        }
    }
}

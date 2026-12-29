package com.aitodo.aitodo

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.graphics.Typeface

/**
 * Renders a crisp anti-aliased circular progress ring with percentage label
 * for Android Home Screen Widgets (RemoteViews).
 */
object WidgetRingRenderer {
    fun render(
        sizePx: Int,
        progressPercent: Int,
        trackHex: String,
        activeHex: String,
        textHex: String
    ): Bitmap {
        val safeSize = sizePx.coerceIn(64, 320)
        val bmp = Bitmap.createBitmap(safeSize, safeSize, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)

        val strokeWidth = safeSize * 0.11f
        val pad = strokeWidth / 2f + 2f
        val rect = RectF(pad, pad, safeSize - pad, safeSize - pad)

        val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            style = Paint.Style.STROKE
            color = Color.parseColor(trackHex)
            this.strokeWidth = strokeWidth
            strokeCap = Paint.Cap.ROUND
        }
        canvas.drawArc(rect, 0f, 360f, false, trackPaint)

        val sweep = (progressPercent.coerceIn(0, 100) / 100f) * 360f
        if (sweep > 0f) {
            val activePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                color = Color.parseColor(activeHex)
                this.strokeWidth = strokeWidth
                strokeCap = Paint.Cap.ROUND
            }
            canvas.drawArc(rect, -90f, sweep, false, activePaint)
        }

        val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor(textHex)
            textSize = safeSize * 0.25f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            textAlign = Paint.Align.CENTER
        }
        val textY = (safeSize / 2f) - ((textPaint.descent() + textPaint.ascent()) / 2f)
        canvas.drawText("${progressPercent.coerceIn(0, 100)}%", safeSize / 2f, textY, textPaint)

        return bmp
    }
}

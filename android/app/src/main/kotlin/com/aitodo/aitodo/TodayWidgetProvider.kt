package com.aitodo.aitodo

import android.appwidget.AppWidgetManager
import android.content.Context
import android.content.SharedPreferences
import android.graphics.Color
import android.net.Uri
import android.os.Bundle
import android.text.SpannableString
import android.text.Spanned
import android.text.style.StrikethroughSpan
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import es.antonborri.home_widget.HomeWidgetBackgroundIntent
import es.antonborri.home_widget.HomeWidgetLaunchIntent
import es.antonborri.home_widget.HomeWidgetPlugin
import es.antonborri.home_widget.HomeWidgetProvider

class TodayWidgetProvider : HomeWidgetProvider() {
    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        val widgetData = HomeWidgetPlugin.getData(context)
        onUpdate(context, appWidgetManager, intArrayOf(appWidgetId), widgetData)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
        widgetData: SharedPreferences
    ) {
        val rowIds = intArrayOf(
            R.id.today_row_1,
            R.id.today_row_2,
            R.id.today_row_3,
            R.id.today_row_4,
            R.id.today_row_5,
            R.id.today_row_6,
            R.id.today_row_7
        )
        val checkIds = intArrayOf(
            R.id.today_check_1,
            R.id.today_check_2,
            R.id.today_check_3,
            R.id.today_check_4,
            R.id.today_check_5,
            R.id.today_check_6,
            R.id.today_check_7
        )
        val textIds = intArrayOf(
            R.id.today_text_1,
            R.id.today_text_2,
            R.id.today_text_3,
            R.id.today_text_4,
            R.id.today_text_5,
            R.id.today_text_6,
            R.id.today_text_7
        )

        val density = context.resources.displayMetrics.density

        appWidgetIds.forEach { widgetId ->
            val options = appWidgetManager.getAppWidgetOptions(widgetId)
            val heightDp = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 250)

            val views = RemoteViews(context.packageName, R.layout.today_widget).apply {
                val badge = widgetData.getString("today_badge", "0/0")
                val progress = widgetData.getInt("today_progress", 0)
                val rawLines = widgetData.getString("today_items", "") ?: ""
                val lines = rawLines.split("\n").filter { it.isNotBlank() }
                val rawIds = widgetData.getString("today_ids", "") ?: ""
                val ids = rawIds.split("\n").filter { it.isNotBlank() }
                val visibleCount = lines.size.coerceIn(1, 7)

                val availableHeight = (heightDp - 78).coerceAtLeast(80)
                val perRowDp = availableHeight / visibleCount
                val itemTextSp = when {
                    perRowDp >= 44 -> 17.5f
                    perRowDp >= 35 -> 16.0f
                    perRowDp >= 28 -> 14.5f
                    else -> 13.0f
                }
                val titleSp = when {
                    heightDp >= 260 -> 17.0f
                    heightDp >= 200 -> 15.5f
                    else -> 14.0f
                }
                val rowPadV = ((perRowDp - itemTextSp - 8) / 2f).coerceIn(3f, 12f)
                val rowPadPx = (rowPadV * density).toInt()

                setTextViewText(R.id.today_widget_title, "Today")
                setTextViewTextSize(R.id.today_widget_title, TypedValue.COMPLEX_UNIT_SP, titleSp)
                setTextViewText(R.id.today_widget_badge, badge)
                setTextViewTextSize(
                    R.id.today_widget_badge,
                    TypedValue.COMPLEX_UNIT_SP,
                    (titleSp - 4f).coerceAtLeast(11f)
                )
                setProgressBar(R.id.today_widget_progress, 100, progress, false)

                setViewVisibility(
                    R.id.today_widget_empty,
                    if (lines.isEmpty()) View.VISIBLE else View.GONE
                )

                for (i in 0 until 7) {
                    if (i < lines.size) {
                        val line = lines[i]
                        val isDone = line.startsWith("✓ ")
                        val label = line.removePrefix("✓ ").removePrefix("○ ").trim()
                        val displayText: CharSequence = if (isDone) {
                            SpannableString(label).apply {
                                setSpan(
                                    StrikethroughSpan(),
                                    0,
                                    length,
                                    Spanned.SPAN_EXCLUSIVE_EXCLUSIVE
                                )
                            }
                        } else {
                            label
                        }

                        setViewVisibility(rowIds[i], View.VISIBLE)
                        setViewPadding(rowIds[i], 0, rowPadPx, 0, rowPadPx)
                        setImageViewResource(
                            checkIds[i],
                            if (isDone) R.drawable.widget_checkbox_rose_checked
                            else R.drawable.widget_checkbox_rose
                        )
                        setTextViewText(textIds[i], displayText)
                        setTextViewTextSize(textIds[i], TypedValue.COMPLEX_UNIT_SP, itemTextSp)
                        setTextColor(
                            textIds[i],
                            Color.parseColor(if (isDone) "#94A3B8" else "#1E293B")
                        )
                        // Interactive checkbox toggle right on the Home Screen widget!
                        val taskId = ids.getOrNull(i)
                        if (!taskId.isNullOrBlank()) {
                            val toggleIntent = HomeWidgetBackgroundIntent.getBroadcast(
                                context,
                                Uri.parse("pocketplan://toggle?id=${Uri.encode(taskId)}")
                            )
                            setOnClickPendingIntent(rowIds[i], toggleIntent)
                        }
                    } else {
                        setViewVisibility(rowIds[i], View.GONE)
                    }
                }

                // Show circular progress ring in extra bottom space; auto-hide if widget is tight
                val estimatedRowsHeight = lines.size * (itemTextSp + 8f + rowPadV * 2f)
                val leftoverDp = heightDp - 76f - estimatedRowsHeight
                if (leftoverDp >= 44f) {
                    val ringDp = leftoverDp.coerceIn(40f, 76f)
                    val ringPx = (ringDp * density).toInt()
                    val ringBitmap = WidgetRingRenderer.render(
                        sizePx = ringPx,
                        progressPercent = progress,
                        trackHex = "#FFE4E6",
                        activeHex = "#E11D48",
                        textHex = "#BE123C"
                    )
                    setViewVisibility(R.id.today_ring_container, View.VISIBLE)
                    setImageViewBitmap(R.id.today_ring_image, ringBitmap)
                } else {
                    setViewVisibility(R.id.today_ring_container, View.GONE)
                }

                // Deep link directly to Today (Home tab)
                val pendingIntent = HomeWidgetLaunchIntent.getActivity(
                    context,
                    MainActivity::class.java,
                    Uri.parse("pocketplan://today")
                )
                setOnClickPendingIntent(R.id.today_widget_root, pendingIntent)
            }
            appWidgetManager.updateAppWidget(widgetId, views)
        }
    }
}

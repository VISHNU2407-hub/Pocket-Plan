package com.aitodo.aitodo

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Color
import android.os.Bundle
import android.widget.ArrayAdapter
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import es.antonborri.home_widget.HomeWidgetPlugin
import org.json.JSONObject

class PinnedListConfigActivity : Activity() {
    private var appWidgetId = AppWidgetManager.INVALID_APPWIDGET_ID

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)

        appWidgetId = intent?.extras?.getInt(
            AppWidgetManager.EXTRA_APPWIDGET_ID,
            AppWidgetManager.INVALID_APPWIDGET_ID
        ) ?: AppWidgetManager.INVALID_APPWIDGET_ID

        if (appWidgetId == AppWidgetManager.INVALID_APPWIDGET_ID) {
            finish()
            return
        }

        val widgetData = HomeWidgetPlugin.getData(this)
        val rawJson = widgetData.getString("all_lists_json", "{}") ?: "{}"
        val listNames = mutableListOf<String>()
        val displayLabels = mutableListOf<String>()

        try {
            val json = JSONObject(rawJson)
            val keys = json.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                val obj = json.optJSONObject(key)
                val badge = obj?.optString("badge", "0/0") ?: "0/0"
                listNames.add(key)
                displayLabels.add("$key  ($badge)")
            }
        } catch (_: Exception) {
            // Fall through to empty state
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#F6F7FB"))
            setPadding(48, 72, 48, 48)
        }

        val titleView = TextView(this).apply {
            text = "Choose a List for this Widget"
            textSize = 20f
            setTextColor(Color.parseColor("#0F172A"))
            setPadding(0, 0, 0, 24)
        }
        root.addView(titleView)

        if (listNames.isEmpty()) {
            val emptyView = TextView(this).apply {
                text = "No lists yet. Open AITodo and create or scan a list first, then add this widget again."
                textSize = 15f
                setTextColor(Color.parseColor("#475569"))
            }
            root.addView(emptyView)
            setContentView(root)
            return
        }

        val listView = ListView(this).apply {
            adapter = ArrayAdapter(
                this@PinnedListConfigActivity,
                android.R.layout.simple_list_item_1,
                displayLabels
            )
            setOnItemClickListener { _, _, position, _ ->
                val selectedName = listNames[position]
                widgetData.edit()
                    .putString("pinned_list_for_widget_$appWidgetId", selectedName)
                    .apply()

                val manager = AppWidgetManager.getInstance(this@PinnedListConfigActivity)
                PinnedListWidgetProvider().onUpdate(
                    this@PinnedListConfigActivity,
                    manager,
                    intArrayOf(appWidgetId),
                    widgetData
                )

                val resultValue = Intent().putExtra(
                    AppWidgetManager.EXTRA_APPWIDGET_ID,
                    appWidgetId
                )
                setResult(RESULT_OK, resultValue)
                finish()
            }
        }
        root.addView(listView)
        setContentView(root)
    }
}

import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:home_widget/home_widget.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/task.dart';

/// Syncs live Today (Daily + Today + List tasks scheduled for today) and a full
/// JSON snapshot of all lists (including task IDs for interactive checkboxes)
/// to Android Home Screen Widgets using parallel writes for low latency.
class WidgetService {
  static const todayWidgetAndroid = 'TodayWidgetProvider';
  static const pinnedWidgetAndroid = 'PinnedListWidgetProvider';
  static const _pinnedListPrefKey = 'aitodo_pinned_list_name';

  static Future<String?> loadPinnedListName() async {
    final prefs = await SharedPreferences.getInstance();
    final name = prefs.getString(_pinnedListPrefKey)?.trim();
    return (name == null || name.isEmpty) ? null : name;
  }

  static Future<void> setPinnedListName(String? listName) async {
    final prefs = await SharedPreferences.getInstance();
    if (listName == null || listName.trim().isEmpty) {
      await prefs.remove(_pinnedListPrefKey);
    } else {
      await prefs.setString(_pinnedListPrefKey, listName.trim());
    }
  }

  static Future<void> syncTasks(
    List<TaskItem> tasks, {
    String? pinnedListName,
  }) async {
    try {
      final today = todayDateString();
      final pinnedName = pinnedListName ?? await loadPinnedListName();

      // Today widget includes: Daily habits + Today tasks + List tasks scheduled for today
      final combinedToday = <TaskItem>[
        ...tasks.where((t) => t.scope == TaskScope.daily),
        ...tasks.where((t) =>
            t.scope == TaskScope.today &&
            !t.isCarriedOver &&
            !t.isStaleCompleted),
        ...tasks.where(
            (t) => t.scope == TaskScope.list && t.scheduledDate == today),
      ];

      final todayDone = combinedToday.where((t) => t.isDoneToday).length;
      final todayTotal = combinedToday.length;
      final todayPct =
          todayTotal == 0 ? 0 : ((todayDone / todayTotal) * 100).round();

      final topToday = combinedToday.take(7).toList();
      final todayLines = topToday.map((t) {
        final mark = t.isDoneToday ? '✓' : '○';
        final suffix = t.scope == TaskScope.daily
            ? ' (Daily)'
            : t.scope == TaskScope.list
                ? ' [${t.group}]'
                : '';
        return '$mark ${t.title}$suffix';
      }).join('\n');
      final todayIds = topToday.map((t) => t.id).join('\n');

      // Group all List tasks once
      final grouped = <String, List<TaskItem>>{};
      for (final t in tasks.where((t) => t.scope == TaskScope.list)) {
        grouped.putIfAbsent(t.group, () => []).add(t);
      }
      final listEntries = grouped.entries.toList();

      // Build compact JSON snapshot for independent Pinned List widgets
      final allListsMap = <String, dynamic>{};
      for (final entry in listEntries) {
        final items = entry.value;
        final done = items.where((t) => t.isDoneToday).length;
        final total = items.length;
        final pct = total == 0 ? 0 : ((done / total) * 100).round();
        final topItems = items.take(7).toList();
        allListsMap[entry.key] = {
          'badge': '$done/$total',
          'progress': pct,
          'items': topItems
              .map((t) => '${t.isDoneToday ? '✓' : '○'} ${t.title}')
              .toList(),
          'ids': topItems.map((t) => t.id).toList(),
        };
      }

      // Default fallback pinned list
      final activePinnedName =
          (pinnedName != null && grouped.containsKey(pinnedName))
              ? pinnedName
              : (listEntries.isNotEmpty ? listEntries.first.key : 'Pinned List');
      final pinnedItems = grouped[activePinnedName] ?? const <TaskItem>[];
      final pinnedDone = pinnedItems.where((t) => t.isDoneToday).length;
      final pinnedTotal = pinnedItems.length;
      final pinnedPct =
          pinnedTotal == 0 ? 0 : ((pinnedDone / pinnedTotal) * 100).round();
      final topPinned = pinnedItems.take(7).toList();
      final pinnedLines = topPinned
          .map((t) => '${t.isDoneToday ? '✓' : '○'} ${t.title}')
          .join('\n');
      final pinnedIds = topPinned.map((t) => t.id).join('\n');

      // Write all keys & trigger both widget refreshes in parallel
      await Future.wait([
        HomeWidget.saveWidgetData<String>('today_badge', '$todayDone/$todayTotal'),
        HomeWidget.saveWidgetData<String>('today_items', todayLines),
        HomeWidget.saveWidgetData<String>('today_ids', todayIds),
        HomeWidget.saveWidgetData<int>('today_progress', todayPct),
        HomeWidget.saveWidgetData<String>(
          'all_lists_json',
          jsonEncode(allListsMap),
        ),
        HomeWidget.saveWidgetData<String>('pinned_title', activePinnedName),
        HomeWidget.saveWidgetData<String>(
          'pinned_badge',
          '$pinnedDone/$pinnedTotal',
        ),
        HomeWidget.saveWidgetData<int>('pinned_progress', pinnedPct),
        HomeWidget.saveWidgetData<String>('pinned_items', pinnedLines),
        HomeWidget.saveWidgetData<String>('pinned_ids', pinnedIds),
      ]);

      await Future.wait([
        HomeWidget.updateWidget(androidName: todayWidgetAndroid),
        HomeWidget.updateWidget(androidName: pinnedWidgetAndroid),
      ]);
    } catch (e) {
      debugPrint('WidgetService.syncTasks skipped: $e');
    }
  }
}

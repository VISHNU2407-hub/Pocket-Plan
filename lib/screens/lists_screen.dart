import 'package:flutter/material.dart';
import '../models/task.dart';
import '../theme/group_theme.dart';
import '../widgets/task_form_dialog.dart';

class ListsScreen extends StatefulWidget {
  final List<TaskItem> tasks;
  final String? pinnedListName;
  final String? highlightListName;
  final void Function(String groupName) onPinList;
  final void Function(TaskItem task) onToggle;
  final void Function(String id) onDelete;
  final void Function(String groupName) onDeleteGroup;
  final void Function(List<String> taskIds) onClearCompleted;
  final void Function(String oldGroup, String newGroup) onRenameGroup;
  final void Function({
    required String title,
    required TaskScope scope,
    required String group,
    required TaskPriority priority,
    required String? scheduledDate,
  }) onAddTask;
  final void Function({
    required String id,
    required String title,
    required TaskScope scope,
    required String group,
    required TaskPriority priority,
    required String? scheduledDate,
  }) onEditTask;
  final VoidCallback onOpenCapture;

  const ListsScreen({
    super.key,
    required this.tasks,
    required this.pinnedListName,
    this.highlightListName,
    required this.onPinList,
    required this.onToggle,
    required this.onDelete,
    required this.onDeleteGroup,
    required this.onClearCompleted,
    required this.onRenameGroup,
    required this.onAddTask,
    required this.onEditTask,
    required this.onOpenCapture,
  });

  @override
  State<ListsScreen> createState() => _ListsScreenState();
}

class _ListsScreenState extends State<ListsScreen> {
  String _search = '';
  final Set<String> _expandedGroups = {};

  @override
  void initState() {
    super.initState();
    if (widget.highlightListName != null) {
      _expandedGroups.add(widget.highlightListName!);
    }
  }

  @override
  void didUpdateWidget(covariant ListsScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.highlightListName != null &&
        widget.highlightListName != oldWidget.highlightListName) {
      _expandedGroups.add(widget.highlightListName!);
    }
  }

  Future<void> _showRenameGroupDialog(
    BuildContext context,
    String oldGroup,
    List<String> existingGroups,
  ) async {
    final ctrl = TextEditingController(text: oldGroup);
    final newName = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Rename List'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          decoration: const InputDecoration(
            labelText: 'List name',
            border: OutlineInputBorder(),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, ctrl.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (newName == null || newName.isEmpty || newName == oldGroup) return;

    final collides = existingGroups.any(
      (g) => g.toLowerCase() == newName.toLowerCase() && g != oldGroup,
    );
    if (collides && context.mounted) {
      final mergeOk = await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: const Text('Merge lists?'),
          content: Text(
            'A list named "$newName" already exists. Merge "$oldGroup" into it?',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Merge'),
            ),
          ],
        ),
      );
      if (mergeOk != true) return;
    }
    widget.onRenameGroup(oldGroup, newName);
  }

  Future<void> _confirmClearDone(
    BuildContext context,
    List<TaskItem> items,
    String label,
  ) async {
    final doneIds = items.where((t) => t.isDoneToday).map((t) => t.id).toList();
    if (doneIds.isEmpty) return;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Clear completed?'),
        content: Text('Delete ${doneIds.length} completed item(s) from "$label"?'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Clear'),
          ),
        ],
      ),
    );
    if (ok == true) widget.onClearCompleted(doneIds);
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final query = _search.trim().toLowerCase();
    final todayStr = todayDateString();

    final listTasks = widget.tasks.where((t) {
      if (t.scope != TaskScope.list) return false;
      if (query.isEmpty) return true;
      return t.title.toLowerCase().contains(query) ||
          t.group.toLowerCase().contains(query) ||
          t.category.toLowerCase().contains(query);
    }).toList();

    final grouped = <String, List<TaskItem>>{};
    for (final t in listTasks) {
      grouped.putIfAbsent(t.group, () => []).add(t);
    }

    // Move highlighted widget-linked list to the top for instant clarity
    final entries = grouped.entries.toList();
    if (widget.highlightListName != null) {
      entries.sort((a, b) {
        if (a.key == widget.highlightListName) return -1;
        if (b.key == widget.highlightListName) return 1;
        return 0;
      });
    }
    final existingNames = grouped.keys.toList();

    return Scaffold(
      appBar: AppBar(
        title: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('Lists'),
            Text(
              '${entries.length} list(s) · ${listTasks.length} item(s)',
              style: TextStyle(
                fontSize: 12,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ),
          ],
        ),
        actions: [
          IconButton(
            tooltip: 'New List Item',
            icon: const Icon(Icons.add),
            onPressed: () => showTaskFormDialog(
              context: context,
              defaultScope: TaskScope.list,
              onSave: widget.onAddTask,
            ),
          ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => showTaskFormDialog(
          context: context,
          defaultScope: TaskScope.list,
          onSave: widget.onAddTask,
        ),
        icon: const Icon(Icons.add),
        label: const Text('List Item'),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 96),
        children: [
          TextField(
            onChanged: (v) => setState(() => _search = v),
            decoration: const InputDecoration(
              isDense: true,
              prefixIcon: Icon(Icons.search),
              hintText: 'Search lists or items...',
              border: OutlineInputBorder(),
            ),
          ),
          const SizedBox(height: 14),
          if (entries.isEmpty)
            Container(
              padding: const EdgeInsets.all(32),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: Theme.of(context).colorScheme.outlineVariant,
                ),
              ),
              child: Column(
                children: [
                  Icon(
                    Icons.folder_open_rounded,
                    size: 48,
                    color: Theme.of(context).colorScheme.primary.withValues(alpha: 0.6),
                  ),
                  const SizedBox(height: 10),
                  const Text(
                    'No lists yet',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Tap Scan or + List Item to create grouped checklists like ML Projects.',
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 13,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                  const SizedBox(height: 12),
                  FilledButton.tonalIcon(
                    onPressed: widget.onOpenCapture,
                    icon: const Icon(Icons.auto_awesome, size: 17),
                    label: const Text('Scan Image'),
                  ),
                ],
              ),
            )
          else
            for (var i = 0; i < entries.length; i++) ...[
              Builder(builder: (context) {
                final groupName = entries[i].key;
                final items = entries[i].value;
                final palette = getGroupPalette(groupName, i);
                final done = items.where((t) => t.isDoneToday).length;
                final progress = items.isEmpty ? 0.0 : done / items.length;
                final isPinned = widget.pinnedListName == groupName;
                final isHighlighted = widget.highlightListName == groupName;
                final isExpanded =
                    query.isNotEmpty || _expandedGroups.contains(groupName);

                return AnimatedContainer(
                  duration: const Duration(milliseconds: 220),
                  curve: Curves.easeOutCubic,
                  margin: const EdgeInsets.only(bottom: 10),
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: isDark ? palette.cardBgDark : palette.cardBgLight,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(
                      color: isHighlighted
                          ? palette.accent
                          : (isDark ? palette.borderDark : palette.borderLight),
                      width: isHighlighted ? 2.0 : 1.0,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      // Tappable header to expand/collapse
                      InkWell(
                        borderRadius: BorderRadius.circular(12),
                        onTap: () {
                          setState(() {
                            if (_expandedGroups.contains(groupName)) {
                              _expandedGroups.remove(groupName);
                            } else {
                              _expandedGroups.add(groupName);
                            }
                          });
                        },
                        child: Padding(
                          padding: const EdgeInsets.symmetric(vertical: 2),
                          child: Row(
                            children: [
                              Container(
                                width: 10,
                                height: 10,
                                decoration: BoxDecoration(
                                  color: palette.accent,
                                  shape: BoxShape.circle,
                                ),
                              ),
                              const SizedBox(width: 10),
                              Expanded(
                                child: Text(
                                  groupName,
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                  ),
                                  overflow: TextOverflow.ellipsis,
                                ),
                              ),
                              if (isPinned)
                                const Padding(
                                  padding: EdgeInsets.only(right: 6),
                                  child: Icon(
                                    Icons.push_pin,
                                    size: 15,
                                    color: Color(0xFF059669),
                                  ),
                                ),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 9,
                                  vertical: 3,
                                ),
                                decoration: BoxDecoration(
                                  color: isDark
                                      ? palette.badgeBgDark
                                      : palette.badgeBgLight,
                                  borderRadius: BorderRadius.circular(999),
                                ),
                                child: Text(
                                  '$done/${items.length}',
                                  style: TextStyle(
                                    fontSize: 12,
                                    fontWeight: FontWeight.w600,
                                    color: palette.accent,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 4),
                              AnimatedRotation(
                                turns: isExpanded ? 0.5 : 0.0,
                                duration: const Duration(milliseconds: 200),
                                child: Icon(
                                  Icons.keyboard_arrow_down_rounded,
                                  size: 22,
                                  color: palette.accent,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const SizedBox(height: 8),
                      ClipRRect(
                        borderRadius: BorderRadius.circular(999),
                        child: LinearProgressIndicator(
                          value: progress,
                          minHeight: 4.5,
                          backgroundColor:
                              isDark ? palette.badgeBgDark : palette.badgeBgLight,
                          valueColor: AlwaysStoppedAnimation(palette.accent),
                        ),
                      ),
                      AnimatedCrossFade(
                        duration: const Duration(milliseconds: 220),
                        crossFadeState: isExpanded
                            ? CrossFadeState.showSecond
                            : CrossFadeState.showFirst,
                        firstChild: const SizedBox.shrink(),
                        secondChild: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            const SizedBox(height: 6),
                            // Quick group action bar when expanded
                            Row(
                              mainAxisAlignment: MainAxisAlignment.end,
                              children: [
                                if (done > 0)
                                  TextButton.icon(
                                    style: TextButton.styleFrom(
                                      visualDensity: VisualDensity.compact,
                                    ),
                                    onPressed: () =>
                                        _confirmClearDone(context, items, groupName),
                                    icon: const Icon(Icons.cleaning_services_outlined, size: 14),
                                    label: const Text('Clear done', style: TextStyle(fontSize: 11)),
                                  ),
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  tooltip: isPinned
                                      ? 'Pinned to widget'
                                      : 'Pin as default widget list',
                                  icon: Icon(
                                    isPinned ? Icons.push_pin : Icons.push_pin_outlined,
                                    size: 17,
                                    color: isPinned ? const Color(0xFF059669) : null,
                                  ),
                                  onPressed: () => widget.onPinList(groupName),
                                ),
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(Icons.edit_outlined, size: 17),
                                  onPressed: () => _showRenameGroupDialog(
                                    context,
                                    groupName,
                                    existingNames,
                                  ),
                                ),
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(Icons.delete_outline, size: 17),
                                  onPressed: () async {
                                    final ok = await showDialog<bool>(
                                      context: context,
                                      builder: (ctx) => AlertDialog(
                                        title: Text('Delete "$groupName"?'),
                                        content: Text(
                                          'Delete all ${items.length} item(s) in this list?',
                                        ),
                                        actions: [
                                          TextButton(
                                            onPressed: () => Navigator.pop(ctx, false),
                                            child: const Text('Cancel'),
                                          ),
                                          FilledButton(
                                            onPressed: () => Navigator.pop(ctx, true),
                                            child: const Text('Delete'),
                                          ),
                                        ],
                                      ),
                                    );
                                    if (ok == true) widget.onDeleteGroup(groupName);
                                  },
                                ),
                              ],
                            ),
                            for (final task in items)
                              InkWell(
                                borderRadius: BorderRadius.circular(10),
                                onTap: () => widget.onToggle(task),
                                child: Padding(
                                  padding: const EdgeInsets.symmetric(vertical: 2),
                                  child: Row(
                                    children: [
                                      Checkbox(
                                        value: task.isDoneToday,
                                        activeColor: palette.accent,
                                        shape: RoundedRectangleBorder(
                                          borderRadius: BorderRadius.circular(5),
                                        ),
                                        onChanged: (_) => widget.onToggle(task),
                                      ),
                                      Expanded(
                                        child: Text(
                                          task.title,
                                          style: TextStyle(
                                            fontSize: 14,
                                            decoration: task.isDoneToday
                                                ? TextDecoration.lineThrough
                                                : null,
                                            color: task.isDoneToday
                                                ? Theme.of(context)
                                                    .colorScheme
                                                    .onSurfaceVariant
                                                : null,
                                          ),
                                        ),
                                      ),
                                      if (task.scheduledDate != null)
                                        Container(
                                          margin: const EdgeInsets.only(right: 4),
                                          padding: const EdgeInsets.symmetric(
                                            horizontal: 7,
                                            vertical: 2,
                                          ),
                                          decoration: BoxDecoration(
                                            color: task.scheduledDate == todayStr
                                                ? Colors.amber.withValues(alpha: 0.2)
                                                : Colors.blueGrey.withValues(alpha: 0.1),
                                            borderRadius: BorderRadius.circular(999),
                                          ),
                                          child: Text(
                                            task.scheduledDate == todayStr
                                                ? 'Today'
                                                : task.scheduledDate!,
                                            style: TextStyle(
                                              fontSize: 10,
                                              fontWeight: FontWeight.w600,
                                              color: task.scheduledDate == todayStr
                                                  ? Colors.amber.shade800
                                                  : Theme.of(context)
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                            ),
                                          ),
                                        ),
                                      IconButton(
                                        visualDensity: VisualDensity.compact,
                                        icon: const Icon(Icons.edit_outlined, size: 15),
                                        onPressed: () => showTaskFormDialog(
                                          context: context,
                                          initialTask: task,
                                          onSave: ({
                                            required title,
                                            required scope,
                                            required group,
                                            required priority,
                                            required scheduledDate,
                                          }) {
                                            widget.onEditTask(
                                              id: task.id,
                                              title: title,
                                              scope: scope,
                                              group: group,
                                              priority: priority,
                                              scheduledDate: scheduledDate,
                                            );
                                          },
                                        ),
                                      ),
                                      IconButton(
                                        visualDensity: VisualDensity.compact,
                                        icon: const Icon(Icons.close, size: 15),
                                        onPressed: () => widget.onDelete(task.id),
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                          ],
                        ),
                      ),
                    ],
                  ),
                );
              }),
            ],
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import '../models/task.dart';
import '../theme/group_theme.dart';
import '../widgets/task_form_dialog.dart';

class HomeScreen extends StatefulWidget {
  final List<TaskItem> tasks;
  final String userName;
  final Future<void> Function(String name) onSaveUserName;
  final void Function(TaskItem task) onToggle;
  final void Function(String taskId) onDelete;
  final void Function(List<String> taskIds) onClearCompleted;
  final void Function(List<String> taskIds) onMoveToToday;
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

  const HomeScreen({
    super.key,
    required this.tasks,
    required this.userName,
    required this.onSaveUserName,
    required this.onToggle,
    required this.onDelete,
    required this.onClearCompleted,
    required this.onMoveToToday,
    required this.onAddTask,
    required this.onEditTask,
  });

  @override
  State<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends State<HomeScreen> {
  final _quickTitleCtrl = TextEditingController();
  TaskScope _quickScope = TaskScope.today;

  @override
  void dispose() {
    _quickTitleCtrl.dispose();
    super.dispose();
  }

  void _submitQuickAdd() {
    final title = _quickTitleCtrl.text.trim();
    if (title.isEmpty) return;
    widget.onAddTask(
      title: title,
      scope: _quickScope,
      group: _quickScope == TaskScope.daily ? 'Daily' : 'Today',
      priority: TaskPriority.none,
      scheduledDate: _quickScope == TaskScope.today ? todayDateString() : null,
    );
    _quickTitleCtrl.clear();
  }

  String _greetingText() {
    final hour = DateTime.now().hour;
    final prefix = hour < 12 && hour >= 5
        ? 'Good morning'
        : hour < 17 && hour >= 12
            ? 'Good afternoon'
            : hour < 21 && hour >= 17
                ? 'Good evening'
                : 'Good night';
    final name = widget.userName.trim();
    return name.isEmpty ? '$prefix, User' : '$prefix, $name';
  }

  Future<void> _showNameDialog(BuildContext context) async {
    final ctrl = TextEditingController(text: widget.userName);
    final saved = await showDialog<String>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Your Name'),
        content: TextField(
          controller: ctrl,
          autofocus: true,
          textCapitalization: TextCapitalization.words,
          decoration: const InputDecoration(
            hintText: 'Enter your name...',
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
    if (saved != null) {
      await widget.onSaveUserName(saved);
    }
  }

  Future<void> _confirmClearDone(
    BuildContext context,
    List<TaskItem> items,
  ) async {
    final completed = items.where((t) => t.isDoneToday).toList();
    if (completed.isEmpty) return;

    final standaloneIds = completed
        .where((t) => t.scope == TaskScope.today)
        .map((t) => t.id)
        .toList();
    final hasMirrored = completed.any((t) => t.scope == TaskScope.list);

    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Clear completed?'),
        content: Text(
          hasMirrored
              ? 'Clear ${completed.length} completed item(s) from Today? (List items stay saved as completed in Lists.)'
              : 'Delete ${standaloneIds.length} completed task(s) from Today?',
        ),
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
    if (ok == true && standaloneIds.isNotEmpty) {
      widget.onClearCompleted(standaloneIds);
    }
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;

    final dailyTasks =
        widget.tasks.where((t) => t.scope == TaskScope.daily).toList();
    final carriedOver = widget.tasks.where((t) => t.isCarriedOver).toList();
    final todayTasks =
        widget.tasks.where((t) => t.isScheduledForToday).toList();

    final dailyDone = dailyTasks.where((t) => t.isDoneToday).length;
    final todayDone = todayTasks.where((t) => t.isDoneToday).length;
    final focusTotal = dailyTasks.length + todayTasks.length;
    final focusDone = dailyDone + todayDone;
    final focusPct = focusTotal == 0 ? 0.0 : focusDone / focusTotal;

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => showTaskFormDialog(
          context: context,
          defaultScope: TaskScope.today,
          onSave: widget.onAddTask,
        ),
        icon: const Icon(Icons.add),
        label: const Text('Add'),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        children: [
          // Personal Greeting Hero (clean, no extra Scan button)
          Container(
            padding: const EdgeInsets.all(20),
            decoration: BoxDecoration(
              borderRadius: BorderRadius.circular(22),
              gradient: const LinearGradient(
                colors: [
                  Color(0xFF4F46E5),
                  Color(0xFF7C3AED),
                  Color(0xFFC026D3),
                ],
                begin: Alignment.topLeft,
                end: Alignment.bottomRight,
              ),
              boxShadow: [
                BoxShadow(
                  color: const Color(0xFF4F46E5).withValues(alpha: 0.25),
                  blurRadius: 16,
                  offset: const Offset(0, 8),
                ),
              ],
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                InkWell(
                  borderRadius: BorderRadius.circular(10),
                  onTap: () => _showNameDialog(context),
                  child: Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Flexible(
                        child: Text(
                          _greetingText(),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 22,
                            fontWeight: FontWeight.bold,
                            color: Colors.white,
                          ),
                        ),
                      ),
                      if (widget.userName.trim().isEmpty) ...[
                        const SizedBox(width: 6),
                        Icon(
                          Icons.edit_outlined,
                          size: 16,
                          color: Colors.white.withValues(alpha: 0.75),
                        ),
                      ],
                    ],
                  ),
                ),
                const SizedBox(height: 6),
                Text(
                  focusTotal > 0
                      ? '$focusDone of $focusTotal done today (${(focusPct * 100).round()}%)'
                      : 'Daily habits & today\'s focus.',
                  style: const TextStyle(color: Color(0xFFE0E7FF), fontSize: 13),
                ),
                if (focusTotal > 0) ...[
                  const SizedBox(height: 12),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: focusPct,
                      minHeight: 6,
                      backgroundColor: Colors.white.withValues(alpha: 0.25),
                      valueColor: const AlwaysStoppedAnimation(Colors.white),
                    ),
                  ),
                ],
              ],
            ),
          ),

          // Carried-over "From Earlier" banner
          if (carriedOver.isNotEmpty) ...[
            const SizedBox(height: 14),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                color: isDark ? const Color(0xFF2B1218) : const Color(0xFFFFF1F2),
                borderRadius: BorderRadius.circular(18),
                border: Border.all(
                  color: isDark ? const Color(0xFF5C1E2E) : const Color(0xFFFECDD3),
                ),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          'From Earlier (${carriedOver.length})',
                          style: const TextStyle(
                            fontWeight: FontWeight.w700,
                            color: Color(0xFFBE123C),
                          ),
                        ),
                      ),
                      TextButton(
                        onPressed: () => widget.onMoveToToday(
                          carriedOver.map((t) => t.id).toList(),
                        ),
                        child: const Text('Move to Today'),
                      ),
                      TextButton(
                        onPressed: () => widget.onClearCompleted(
                          carriedOver.map((t) => t.id).toList(),
                        ),
                        child: const Text(
                          'Clear',
                          style: TextStyle(color: Color(0xFFBE123C)),
                        ),
                      ),
                    ],
                  ),
                  for (final task in carriedOver)
                    _buildTaskRow(context, task, const Color(0xFFE11D48)),
                ],
              ),
            ),
          ],

          const SizedBox(height: 14),

          // Clean Quick Add (Daily | Today only)
          Card(
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18),
              side: BorderSide(
                color: Theme.of(context).colorScheme.outlineVariant,
              ),
            ),
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Wrap(
                    spacing: 6,
                    children: [
                      ChoiceChip(
                        avatar: const Icon(Icons.repeat, size: 15),
                        label: const Text('Daily'),
                        selected: _quickScope == TaskScope.daily,
                        onSelected: (_) =>
                            setState(() => _quickScope = TaskScope.daily),
                      ),
                      ChoiceChip(
                        avatar: const Icon(Icons.wb_sunny_outlined, size: 15),
                        label: const Text('Today'),
                        selected: _quickScope == TaskScope.today,
                        onSelected: (_) =>
                            setState(() => _quickScope = TaskScope.today),
                      ),
                    ],
                  ),
                  const SizedBox(height: 8),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _quickTitleCtrl,
                          onSubmitted: (_) => _submitQuickAdd(),
                          decoration: InputDecoration(
                            isDense: true,
                            hintText: _quickScope == TaskScope.daily
                                ? 'Add a daily repeating habit...'
                                : 'Add a task for today...',
                            border: const OutlineInputBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: _submitQuickAdd,
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                ],
              ),
            ),
          ),

          const SizedBox(height: 14),

          // Daily Card
          _buildGroupCard(
            context: context,
            title: 'Daily',
            subtitle: 'repeats every day',
            icon: Icons.repeat,
            palette: getGroupPalette('Quick Tasks'),
            isDark: isDark,
            items: dailyTasks,
            emptyText: 'No daily habits yet. Add DSA, reading, or workout.',
            onClearDone: null,
          ),

          const SizedBox(height: 12),

          // Today Card (includes List tasks scheduled for today!)
          _buildGroupCard(
            context: context,
            title: 'Today',
            subtitle: 'only for today',
            icon: Icons.wb_sunny_outlined,
            palette: getGroupPalette('Not Urgent & Important'),
            isDark: isDark,
            items: todayTasks,
            emptyText: 'Nothing pinned for today.',
            onClearDone: todayDone > 0
                ? () => _confirmClearDone(context, todayTasks)
                : null,
          ),
        ],
      ),
    );
  }

  Widget _buildGroupCard({
    required BuildContext context,
    required String title,
    required String subtitle,
    required IconData icon,
    required GroupPalette palette,
    required bool isDark,
    required List<TaskItem> items,
    required String emptyText,
    required VoidCallback? onClearDone,
  }) {
    final done = items.where((t) => t.isDoneToday).length;
    final progress = items.isEmpty ? 0.0 : done / items.length;

    return Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: isDark ? palette.cardBgDark : palette.cardBgLight,
        borderRadius: BorderRadius.circular(20),
        border: Border.all(
          color: isDark ? palette.borderDark : palette.borderLight,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(icon, size: 17, color: palette.accent),
              const SizedBox(width: 8),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    Text(
                      subtitle,
                      style: TextStyle(
                        fontSize: 11,
                        color: palette.accent.withValues(alpha: 0.85),
                      ),
                    ),
                  ],
                ),
              ),
              if (onClearDone != null)
                TextButton(
                  style: TextButton.styleFrom(
                    visualDensity: VisualDensity.compact,
                    padding: const EdgeInsets.symmetric(horizontal: 6),
                  ),
                  onPressed: onClearDone,
                  child: const Text('Clear done', style: TextStyle(fontSize: 11)),
                ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 3),
                decoration: BoxDecoration(
                  color: isDark ? palette.badgeBgDark : palette.badgeBgLight,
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
            ],
          ),
          const SizedBox(height: 8),
          ClipRRect(
            borderRadius: BorderRadius.circular(999),
            child: LinearProgressIndicator(
              value: progress,
              minHeight: 5,
              backgroundColor:
                  isDark ? palette.badgeBgDark : palette.badgeBgLight,
              valueColor: AlwaysStoppedAnimation(palette.accent),
            ),
          ),
          const SizedBox(height: 6),
          if (items.isEmpty)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 12),
              child: Center(
                child: Text(
                  emptyText,
                  style: TextStyle(
                    fontSize: 12,
                    color: Theme.of(context).colorScheme.onSurfaceVariant,
                  ),
                ),
              ),
            )
          else
            for (final task in items)
              _buildTaskRow(context, task, palette.accent),
        ],
      ),
    );
  }

  Widget _buildTaskRow(BuildContext context, TaskItem task, Color accent) {
    final done = task.isDoneToday;
    final streak = task.effectiveStreak;

    return InkWell(
      borderRadius: BorderRadius.circular(10),
      onTap: () => widget.onToggle(task),
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 2),
        child: Row(
          children: [
            Checkbox(
              value: done,
              activeColor: accent,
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
                  decoration: done ? TextDecoration.lineThrough : null,
                  color: done
                      ? Theme.of(context).colorScheme.onSurfaceVariant
                      : null,
                ),
              ),
            ),
            if (task.scope == TaskScope.list)
              Container(
                margin: const EdgeInsets.only(right: 4),
                padding: const EdgeInsets.symmetric(horizontal: 7, vertical: 2),
                decoration: BoxDecoration(
                  color: const Color(0xFF4F46E5).withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  task.group,
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.w600,
                    color: Color(0xFF4F46E5),
                  ),
                ),
              ),
            if (task.scope == TaskScope.daily && streak > 0)
              Container(
                margin: const EdgeInsets.only(right: 4),
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                decoration: BoxDecoration(
                  color: Colors.deepOrange.withValues(alpha: 0.12),
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  '🔥 ${streak}d',
                  style: const TextStyle(
                    fontSize: 10,
                    fontWeight: FontWeight.bold,
                    color: Colors.deepOrange,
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
    );
  }
}

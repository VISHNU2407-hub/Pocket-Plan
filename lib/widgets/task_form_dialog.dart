import 'package:flutter/material.dart';
import '../models/task.dart';

Future<void> showTaskFormDialog({
  required BuildContext context,
  TaskItem? initialTask,
  TaskScope defaultScope = TaskScope.today,
  String defaultGroup = '',
  required void Function({
    required String title,
    required TaskScope scope,
    required String group,
    required TaskPriority priority,
    required String? scheduledDate,
  }) onSave,
}) async {
  final titleCtrl = TextEditingController(text: initialTask?.title ?? '');
  final groupCtrl = TextEditingController(
    text: initialTask != null && initialTask.scope == TaskScope.list
        ? initialTask.group
        : defaultGroup,
  );
  var scope = initialTask?.scope ?? defaultScope;
  var priority = initialTask?.priority ?? TaskPriority.none;
  String? scheduledDate = initialTask?.scheduledDate;
  String? error;

  await showDialog<void>(
    context: context,
    builder: (ctx) => StatefulBuilder(
      builder: (ctx, setState) {
        final todayStr = todayDateString();
        return AlertDialog(
          title: Text(initialTask == null ? 'New Task' : 'Edit Task'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (error != null) ...[
                  Container(
                    width: double.infinity,
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(8),
                    decoration: BoxDecoration(
                      color: Colors.red.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      error!,
                      style: const TextStyle(color: Colors.red, fontSize: 12),
                    ),
                  ),
                ],
                const Text(
                  'Where does this belong?',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
                ),
                const SizedBox(height: 8),
                SegmentedButton<TaskScope>(
                  segments: const [
                    ButtonSegment(
                      value: TaskScope.daily,
                      label: Text('Daily'),
                      icon: Icon(Icons.repeat, size: 16),
                    ),
                    ButtonSegment(
                      value: TaskScope.today,
                      label: Text('Today'),
                      icon: Icon(Icons.wb_sunny_outlined, size: 16),
                    ),
                    ButtonSegment(
                      value: TaskScope.list,
                      label: Text('List'),
                      icon: Icon(Icons.folder_outlined, size: 16),
                    ),
                  ],
                  selected: {scope},
                  onSelectionChanged: (sel) => setState(() => scope = sel.first),
                ),
                const SizedBox(height: 14),
                TextField(
                  controller: titleCtrl,
                  autofocus: true,
                  decoration: InputDecoration(
                    labelText: 'Task *',
                    hintText: scope == TaskScope.daily
                        ? 'e.g. Solve 2 DSA problems'
                        : scope == TaskScope.today
                            ? 'e.g. Finish API integration'
                            : 'e.g. Spam classifier project',
                    border: const OutlineInputBorder(),
                  ),
                ),
                if (scope == TaskScope.list) ...[
                  const SizedBox(height: 12),
                  TextField(
                    controller: groupCtrl,
                    decoration: const InputDecoration(
                      labelText: 'List / Group Name',
                      hintText: 'e.g. ML Projects',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Plan for a day (optional — stays in List & mirrors in Today)',
                    style: TextStyle(fontSize: 11, fontWeight: FontWeight.w500),
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [
                      ChoiceChip(
                        avatar: const Icon(Icons.wb_sunny_outlined, size: 14),
                        label: const Text('Today'),
                        selected: scheduledDate == todayStr,
                        onSelected: (v) => setState(
                          () => scheduledDate = v ? todayStr : null,
                        ),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.calendar_today, size: 14),
                        label: Text(
                          scheduledDate != null && scheduledDate != todayStr
                              ? scheduledDate!
                              : 'Pick date',
                        ),
                        onPressed: () async {
                          final picked = await showDatePicker(
                            context: ctx,
                            initialDate: DateTime.tryParse(scheduledDate ?? '') ??
                                DateTime.now(),
                            firstDate: DateTime.now().subtract(
                              const Duration(days: 30),
                            ),
                            lastDate: DateTime.now().add(
                              const Duration(days: 365 * 2),
                            ),
                          );
                          if (picked != null) {
                            final formatted =
                                '${picked.year.toString().padLeft(4, '0')}-${picked.month.toString().padLeft(2, '0')}-${picked.day.toString().padLeft(2, '0')}';
                            setState(() => scheduledDate = formatted);
                          }
                        },
                      ),
                      if (scheduledDate != null)
                        ActionChip(
                          label: const Text('Clear'),
                          onPressed: () => setState(() => scheduledDate = null),
                        ),
                    ],
                  ),
                ],
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () {
                final trimmed = titleCtrl.text.trim();
                if (trimmed.isEmpty) {
                  setState(() => error = 'Task title is required.');
                  return;
                }
                final resolvedGroup = scope == TaskScope.daily
                    ? 'Daily'
                    : scope == TaskScope.today
                        ? 'Today'
                        : (groupCtrl.text.trim().isEmpty
                            ? 'General'
                            : groupCtrl.text.trim());
                onSave(
                  title: trimmed,
                  scope: scope,
                  group: resolvedGroup,
                  priority: priority,
                  scheduledDate: scope == TaskScope.today
                      ? todayStr
                      : scope == TaskScope.list
                          ? scheduledDate
                          : null,
                );
                Navigator.pop(ctx);
              },
              child: Text(initialTask == null ? 'Add Task' : 'Save'),
            ),
          ],
        );
      },
    ),
  );
}

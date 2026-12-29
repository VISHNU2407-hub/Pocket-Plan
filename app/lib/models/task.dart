enum TaskPriority { none, low, medium, high }

enum TaskScope { daily, today, list }

String todayDateString() {
  final now = DateTime.now();
  final y = now.year.toString().padLeft(4, '0');
  final m = now.month.toString().padLeft(2, '0');
  final d = now.day.toString().padLeft(2, '0');
  return '$y-$m-$d';
}

String yesterdayDateString() {
  final dt = DateTime.now().subtract(const Duration(days: 1));
  final y = dt.year.toString().padLeft(4, '0');
  final m = dt.month.toString().padLeft(2, '0');
  final d = dt.day.toString().padLeft(2, '0');
  return '$y-$m-$d';
}

class TaskItem {
  final String id;
  final String title;
  final String group;
  final String category;
  final TaskPriority priority;
  final TaskScope scope;
  final bool completed;
  final String? lastCompletedDate; // YYYY-MM-DD (daily auto-reset)
  final int streak; // consecutive daily streak
  final String? scheduledDate; // YYYY-MM-DD (today rollover)
  final String? dueDate;
  final String? notes;
  final DateTime createdAt;

  const TaskItem({
    required this.id,
    required this.title,
    required this.group,
    this.category = 'General',
    this.priority = TaskPriority.none,
    this.scope = TaskScope.list,
    this.completed = false,
    this.lastCompletedDate,
    this.streak = 0,
    this.scheduledDate,
    this.dueDate,
    this.notes,
    required this.createdAt,
  });

  bool get isDoneToday {
    if (scope == TaskScope.daily) {
      return lastCompletedDate == todayDateString();
    }
    return completed;
  }

  int get effectiveStreak {
    if (scope != TaskScope.daily) return 0;
    final today = todayDateString();
    final yesterday = yesterdayDateString();
    if (lastCompletedDate == today || lastCompletedDate == yesterday) {
      return streak > 0 ? streak : (lastCompletedDate == today ? 1 : 0);
    }
    return 0;
  }

  bool get isCarriedOver {
    if (scope != TaskScope.today && scope != TaskScope.list) return false;
    if (completed) return false;
    if (scheduledDate == null || scheduledDate!.isEmpty) return false;
    return scheduledDate!.compareTo(todayDateString()) < 0;
  }

  bool get isStaleCompleted {
    if (scope != TaskScope.today || !completed) return false;
    if (scheduledDate == null || scheduledDate!.isEmpty) return false;
    return scheduledDate!.compareTo(todayDateString()) < 0;
  }

  bool get isScheduledForToday {
    if (scope == TaskScope.today) {
      return !isCarriedOver && !isStaleCompleted;
    }
    if (scope == TaskScope.list) {
      return scheduledDate == todayDateString();
    }
    return false;
  }

  TaskItem copyWith({
    String? title,
    String? group,
    String? category,
    TaskPriority? priority,
    TaskScope? scope,
    bool? completed,
    String? lastCompletedDate,
    bool clearLastCompletedDate = false,
    int? streak,
    String? scheduledDate,
    bool clearScheduledDate = false,
    String? dueDate,
    String? notes,
  }) {
    return TaskItem(
      id: id,
      title: title ?? this.title,
      group: group ?? this.group,
      category: category ?? this.category,
      priority: priority ?? this.priority,
      scope: scope ?? this.scope,
      completed: completed ?? this.completed,
      lastCompletedDate: clearLastCompletedDate
          ? null
          : (lastCompletedDate ?? this.lastCompletedDate),
      streak: streak ?? this.streak,
      scheduledDate:
          clearScheduledDate ? null : (scheduledDate ?? this.scheduledDate),
      dueDate: dueDate ?? this.dueDate,
      notes: notes ?? this.notes,
      createdAt: createdAt,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'group': group,
        'category': category,
        'priority': priority.name,
        'scope': scope.name,
        'completed': completed,
        'lastCompletedDate': lastCompletedDate,
        'streak': streak,
        'scheduledDate': scheduledDate,
        'dueDate': dueDate,
        'notes': notes,
        'createdAt': createdAt.toIso8601String(),
      };

  factory TaskItem.fromJson(Map<String, dynamic> json) {
    final priorityStr = (json['priority'] as String? ?? 'none').toLowerCase();
    final priority = TaskPriority.values.firstWhere(
      (p) => p.name == priorityStr,
      orElse: () => TaskPriority.none,
    );
    final scopeStr = (json['scope'] as String? ?? 'list').toLowerCase();
    final scope = TaskScope.values.firstWhere(
      (s) => s.name == scopeStr,
      orElse: () => TaskScope.list,
    );
    final rawStreak = json['streak'];
    final streak = rawStreak is num && rawStreak >= 0 ? rawStreak.toInt() : 0;

    return TaskItem(
      id: json['id'] as String,
      title: json['title'] as String,
      group: (json['group'] as String?)?.trim().isNotEmpty == true
          ? (json['group'] as String).trim()
          : (json['category'] as String? ?? 'General'),
      category: json['category'] as String? ?? 'General',
      priority: priority,
      scope: scope,
      completed: json['completed'] as bool? ?? false,
      lastCompletedDate: json['lastCompletedDate'] as String?,
      streak: streak,
      scheduledDate: json['scheduledDate'] as String?,
      dueDate: json['dueDate'] as String?,
      notes: json['notes'] as String?,
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

class ReviewItem {
  final String id;
  bool selected;
  String title;
  String category;
  TaskPriority priority;
  TaskScope scope;
  String? dueDate;
  String? notes;

  ReviewItem({
    required this.id,
    this.selected = true,
    required this.title,
    this.category = 'General',
    this.priority = TaskPriority.none,
    this.scope = TaskScope.list,
    this.dueDate,
    this.notes,
  });
}

class ReviewGroup {
  final String groupId; // stable key so renaming never loses focus
  String name;
  final List<ReviewItem> items;

  ReviewGroup({
    required this.groupId,
    required this.name,
    required this.items,
  });
}

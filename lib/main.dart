import 'dart:async';
import 'dart:convert';
import 'dart:io';
import 'package:flutter/material.dart';
import 'package:home_widget/home_widget.dart';
import 'models/collection.dart';
import 'models/task.dart';
import 'screens/capture_screen.dart';
import 'screens/collection_screen.dart';
import 'screens/home_screen.dart';
import 'screens/lists_screen.dart';
import 'screens/settings_screen.dart';
import 'screens/splash_screen.dart';
import 'services/share_service.dart';
import 'services/storage_service.dart';
import 'services/widget_service.dart';

/// Background handler invoked when a user taps a checkbox directly on an
/// Android Home Screen Widget (works even when the app is closed).
@pragma('vm:entry-point')
Future<void> widgetBackgroundCallback(Uri? uri) async {
  if (uri == null || uri.host.toLowerCase() != 'toggle') return;
  final taskId = uri.queryParameters['id']?.trim();
  if (taskId == null || taskId.isEmpty) return;

  final storage = StorageService();
  final tasks = await storage.loadTasks();
  final today = todayDateString();
  final yesterday = yesterdayDateString();

  final updated = tasks.map((t) {
    if (t.id != taskId) return t;
    if (t.scope == TaskScope.daily) {
      final doneToday = t.lastCompletedDate == today;
      if (doneToday) {
        final nextStreak = t.streak > 0 ? t.streak - 1 : 0;
        return t.copyWith(
          completed: false,
          streak: nextStreak,
          lastCompletedDate: nextStreak > 0 ? yesterday : null,
          clearLastCompletedDate: nextStreak == 0,
        );
      } else {
        final continued = t.lastCompletedDate == yesterday;
        return t.copyWith(
          completed: true,
          lastCompletedDate: today,
          streak: continued ? (t.streak > 0 ? t.streak + 1 : 2) : 1,
        );
      }
    }
    return t.copyWith(completed: !t.completed);
  }).toList();

  await storage.saveTasks(updated);
  await WidgetService.syncTasks(updated);
}

void main() {
  WidgetsFlutterBinding.ensureInitialized();
  HomeWidget.registerInteractivityCallback(widgetBackgroundCallback);
  runApp(const AITodoApp());
}

class AITodoApp extends StatefulWidget {
  const AITodoApp({super.key});

  @override
  State<AITodoApp> createState() => _AITodoAppState();
}

class _AITodoAppState extends State<AITodoApp> {
  final _storage = StorageService();
  ThemeMode _themeMode = ThemeMode.system;

  @override
  void initState() {
    super.initState();
    _loadTheme();
  }

  Future<void> _loadTheme() async {
    final mode = await _storage.loadThemeMode();
    if (mounted) setState(() => _themeMode = mode);
  }

  Future<void> _setTheme(ThemeMode mode) async {
    setState(() => _themeMode = mode);
    await _storage.saveThemeMode(mode);
  }

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'PocketPlan',
      debugShowCheckedModeBanner: false,
      themeMode: _themeMode,
      theme: ThemeData(
        useMaterial3: true,
        colorSchemeSeed: const Color(0xFF4F46E5),
        scaffoldBackgroundColor: const Color(0xFFF6F7FB),
      ),
      darkTheme: ThemeData(
        useMaterial3: true,
        brightness: Brightness.dark,
        colorSchemeSeed: const Color(0xFF6366F1),
        scaffoldBackgroundColor: const Color(0xFF090D16),
      ),
      home: RootShell(
        themeMode: _themeMode,
        onChangeTheme: _setTheme,
      ),
    );
  }
}

class RootShell extends StatefulWidget {
  final ThemeMode themeMode;
  final Future<void> Function(ThemeMode mode) onChangeTheme;

  const RootShell({
    super.key,
    required this.themeMode,
    required this.onChangeTheme,
  });

  @override
  State<RootShell> createState() => _RootShellState();
}

class _RootShellState extends State<RootShell> with WidgetsBindingObserver {
  final _storage = StorageService();
  final _shareService = ShareService();
  StreamSubscription<Uri?>? _widgetClickSub;

  int _tab = 0; // 0=Home, 1=Scan, 2=Lists, 3=Saved, 4=Settings
  bool _loaded = false;

  List<TaskItem> _tasks = [];
  List<CollectionCategory> _categories = [];
  List<CollectionItem> _collectionItems = [];
  String? _pinnedListName;
  String? _highlightListName;
  String _userName = '';
  String _apiKey = '';
  String _model = StorageService.defaultModel;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _init();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _shareService.dispose();
    _widgetClickSub?.cancel();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed && _loaded) {
      // Refresh in-memory tasks in case user checked items on a home widget
      _storage.loadTasks().then((fresh) {
        if (mounted) setState(() => _tasks = fresh);
      });
    }
  }

  Future<void> _init() async {
    final results = await Future.wait([
      _storage.loadTasks(),
      _storage.loadCategories(),
      _storage.loadCollectionItems(),
      WidgetService.loadPinnedListName(),
      _storage.loadUserName(),
      _storage.loadApiKey(),
      _storage.loadModel(),
      Future<void>.delayed(const Duration(milliseconds: 1400)),
    ]);

    // Auto-cleanup on startup:
    // - Delete completed standalone "Today" tasks from previous days
    // - Keep unfinished "Today" tasks (shown in "From Earlier" banner)
    // - Keep Daily habits & List tasks intact (clear stale date on completed List items)
    final loadedTasks = results[0] as List<TaskItem>;
    final today = todayDateString();
    var cleanedAny = false;
    final cleanedTasks = <TaskItem>[];
    for (final t in loadedTasks) {
      if (t.isStaleCompleted) {
        cleanedAny = true;
        continue; // remove yesterday's finished Today task permanently
      }
      if (t.scope == TaskScope.list &&
          t.completed &&
          t.scheduledDate != null &&
          t.scheduledDate!.compareTo(today) < 0) {
        cleanedAny = true;
        cleanedTasks.add(t.copyWith(clearScheduledDate: true));
      } else {
        cleanedTasks.add(t);
      }
    }

    if (cleanedAny) {
      await _storage.saveTasks(cleanedTasks);
    }

    if (!mounted) return;
    setState(() {
      _tasks = cleanedTasks;
      _categories = results[1] as List<CollectionCategory>;
      _collectionItems = results[2] as List<CollectionItem>;
      _pinnedListName = results[3] as String?;
      _userName = results[4] as String;
      _apiKey = results[5] as String;
      _model = results[6] as String;
      _loaded = true;
    });

    await WidgetService.syncTasks(_tasks, pinnedListName: _pinnedListName);
    _shareService.startListening(_handleSharedPayload);
    _setupWidgetDeepLinks();
  }

  void _setupWidgetDeepLinks() {
    try {
      // Cold launch from a widget tap
      HomeWidget.initiallyLaunchedFromHomeWidget().then(_handleWidgetUri);
      // Warm launch / app already running
      _widgetClickSub = HomeWidget.widgetClicked.listen(_handleWidgetUri);
    } catch (e) {
      debugPrint('Widget deep-link setup skipped: $e');
    }
  }

  void _handleWidgetUri(Uri? uri) {
    if (uri == null || !mounted) return;
    final host = uri.host.toLowerCase();
    if (host == 'today') {
      setState(() {
        _tab = 0;
        _highlightListName = null;
      });
    } else if (host == 'lists' || host == 'list') {
      final listName = uri.queryParameters['name']?.trim();
      setState(() {
        _tab = 2;
        _highlightListName =
            (listName != null && listName.isNotEmpty) ? listName : null;
      });
    }
  }

  // ---- Incoming Android Share Sheet handler ----
  Future<void> _handleSharedPayload(SharedPayload payload) async {
    if (!mounted) return;

    await showModalBottomSheet<void>(
      context: context,
      useSafeArea: true,
      builder: (ctx) => Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text(
              'Shared to PocketPlan',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.bold),
            ),
            const SizedBox(height: 6),
            if (payload.hasText)
              Text(
                payload.textOrUrl!,
                maxLines: 3,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(fontSize: 13),
              ),
            if (payload.hasImages)
              Text(
                '${payload.imagePaths.length} image(s) received',
                style: const TextStyle(fontSize: 13),
              ),
            const SizedBox(height: 16),
            FilledButton.icon(
              icon: const Icon(Icons.bookmark_add_outlined),
              label: const Text('Save to My Collection'),
              onPressed: () async {
                Navigator.pop(ctx);
                await _saveSharedToCollection(payload);
              },
            ),
            if (payload.hasText) ...[
              const SizedBox(height: 8),
              OutlinedButton.icon(
                icon: const Icon(Icons.wb_sunny_outlined),
                label: const Text('Add as Today Task'),
                onPressed: () {
                  Navigator.pop(ctx);
                  _addTask(
                    title: payload.textOrUrl!.trim(),
                    scope: TaskScope.today,
                    group: 'Today',
                    priority: TaskPriority.none,
                    scheduledDate: todayDateString(),
                  );
                  setState(() => _tab = 0);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(content: Text('Added to Today tasks.')),
                  );
                },
              ),
            ],
            if (payload.hasImages) ...[
              const SizedBox(height: 8),
              OutlinedButton.icon(
                icon: const Icon(Icons.auto_awesome),
                label: const Text('Open AI Capture'),
                onPressed: () {
                  Navigator.pop(ctx);
                  setState(() => _tab = 1);
                },
              ),
            ],
          ],
        ),
      ),
    );
  }

  Future<void> _saveSharedToCollection(SharedPayload payload) async {
    final now = DateTime.now();
    if (_categories.isEmpty) {
      await _createCategory('Saved');
    }
    final catId = _categories.first.id;

    String? imageBase64;
    if (payload.hasImages) {
      try {
        final bytes = await File(payload.imagePaths.first).readAsBytes();
        imageBase64 = base64Encode(bytes);
      } catch (_) {
        // Ignore unreadable image path
      }
    }

    final rawText = payload.textOrUrl?.trim() ?? '';
    final isUrl = rawText.isNotEmpty && isValidHttpUrl(rawText);
    final url = isUrl ? normalizeHttpUrl(rawText) : null;
    final title = isUrl
        ? (getUrlPlatform(url)?.label ?? 'Saved Link')
        : (rawText.isNotEmpty
            ? rawText.split('\n').first.trim()
            : 'Saved Screenshot');

    await _addCollectionItem(
      CollectionItem(
        id: 'col_${now.microsecondsSinceEpoch}',
        title: title.isEmpty ? 'Saved Item' : title,
        url: url,
        description: (!isUrl && rawText.isNotEmpty) ? rawText : null,
        imageBase64: imageBase64,
        categoryId: catId,
        tags: const [],
        status: CollectionStatus.notStarted,
        createdAt: now,
        updatedAt: now,
      ),
    );

    if (mounted) {
      setState(() => _tab = 3);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Saved to My Collection.')),
      );
    }
  }

  // ---- Task Operations ----
  void _persistAndSyncTasks() {
    _storage.saveTasks(_tasks);
    WidgetService.syncTasks(_tasks, pinnedListName: _pinnedListName);
  }

  Future<void> _saveUserName(String name) async {
    setState(() => _userName = name.trim());
    await _storage.saveUserName(name);
  }

  Future<void> _pinListToWidget(String groupName) async {
    setState(() => _pinnedListName = groupName);
    await WidgetService.setPinnedListName(groupName);
    await WidgetService.syncTasks(_tasks, pinnedListName: groupName);
    if (mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('"$groupName" pinned to PocketPlan Pinned List widget!'),
        ),
      );
    }
  }

  void _addTask({
    required String title,
    required TaskScope scope,
    required String group,
    required TaskPriority priority,
    required String? scheduledDate,
  }) {
    final now = DateTime.now();
    setState(() {
      _tasks = [
        TaskItem(
          id: now.microsecondsSinceEpoch.toString(),
          title: title,
          scope: scope,
          group: group,
          category: group,
          priority: priority,
          scheduledDate: scope == TaskScope.today
              ? todayDateString()
              : scope == TaskScope.list
                  ? scheduledDate
                  : null,
          createdAt: now,
        ),
        ..._tasks,
      ];
    });
    _persistAndSyncTasks();
  }

  void _editTask({
    required String id,
    required String title,
    required TaskScope scope,
    required String group,
    required TaskPriority priority,
    required String? scheduledDate,
  }) {
    final today = todayDateString();
    setState(() {
      _tasks = _tasks.map((t) {
        if (t.id != id) return t;
        final leavingDaily = scope != TaskScope.daily && t.scope == TaskScope.daily;
        return t.copyWith(
          title: title,
          scope: scope,
          group: group,
          priority: priority,
          scheduledDate: scope == TaskScope.today
              ? today
              : scope == TaskScope.list
                  ? scheduledDate
                  : null,
          clearScheduledDate: scope == TaskScope.daily ||
              (scope == TaskScope.list && scheduledDate == null),
          clearLastCompletedDate: leavingDaily,
          streak: leavingDaily ? 0 : t.streak,
        );
      }).toList();
    });
    _persistAndSyncTasks();
  }

  void _toggleTask(TaskItem task) {
    final today = todayDateString();
    final yesterday = yesterdayDateString();
    setState(() {
      _tasks = _tasks.map((t) {
        if (t.id != task.id) return t;
        if (t.scope == TaskScope.daily) {
          final doneToday = t.lastCompletedDate == today;
          if (doneToday) {
            final nextStreak = (t.streak > 0 ? t.streak - 1 : 0);
            return t.copyWith(
              completed: false,
              streak: nextStreak,
              lastCompletedDate: nextStreak > 0 ? yesterday : null,
              clearLastCompletedDate: nextStreak == 0,
            );
          } else {
            final continued = t.lastCompletedDate == yesterday;
            return t.copyWith(
              completed: true,
              lastCompletedDate: today,
              streak: continued ? (t.streak > 0 ? t.streak + 1 : 2) : 1,
            );
          }
        }
        return t.copyWith(completed: !t.completed);
      }).toList();
    });
    _persistAndSyncTasks();
  }

  void _deleteTask(String id) {
    setState(() => _tasks = _tasks.where((t) => t.id != id).toList());
    _persistAndSyncTasks();
  }

  void _deleteGroup(String groupName) {
    setState(() {
      _tasks = _tasks
          .where((t) => !(t.scope == TaskScope.list && t.group == groupName))
          .toList();
    });
    _persistAndSyncTasks();
  }

  void _clearCompleted(List<String> taskIds) {
    final idSet = taskIds.toSet();
    setState(() => _tasks = _tasks.where((t) => !idSet.contains(t.id)).toList());
    _persistAndSyncTasks();
  }

  void _moveToToday(List<String> taskIds) {
    final idSet = taskIds.toSet();
    final today = todayDateString();
    setState(() {
      _tasks = _tasks.map((t) {
        if (!idSet.contains(t.id)) return t;
        if (t.scope == TaskScope.list) {
          return t.copyWith(scheduledDate: today);
        }
        return t.copyWith(
          scope: TaskScope.today,
          group: 'Today',
          scheduledDate: today,
        );
      }).toList();
    });
    _persistAndSyncTasks();
  }

  void _renameGroup(String oldGroup, String newGroup) {
    setState(() {
      _tasks = _tasks
          .map((t) => (t.scope == TaskScope.list && t.group == oldGroup)
              ? t.copyWith(group: newGroup)
              : t)
          .toList();
    });
    _persistAndSyncTasks();
  }

  void _addTasksBulk(List<TaskItem> items) {
    setState(() {
      _tasks = [...items, ..._tasks];
      final hasList = items.any((i) => i.scope == TaskScope.list);
      _tab = hasList ? 2 : 0;
    });
    _persistAndSyncTasks();
  }

  // ---- Collection Operations ----
  Future<void> _addCollectionItem(CollectionItem item) async {
    setState(() => _collectionItems = [item, ..._collectionItems]);
    await _storage.saveCollectionItems(_collectionItems);
  }

  Future<void> _updateCollectionItem(CollectionItem updated) async {
    setState(() {
      _collectionItems = _collectionItems
          .map((i) => i.id == updated.id ? updated : i)
          .toList();
    });
    await _storage.saveCollectionItems(_collectionItems);
  }

  Future<void> _deleteCollectionItem(String id) async {
    setState(() {
      _collectionItems = _collectionItems.where((i) => i.id != id).toList();
    });
    await _storage.saveCollectionItems(_collectionItems);
  }

  Future<void> _createCategory(String name) async {
    final now = DateTime.now();
    final cat = CollectionCategory(
      id: 'cat_${now.microsecondsSinceEpoch}',
      name: name,
      createdAt: now,
    );
    setState(() => _categories = [..._categories, cat]);
    await _storage.saveCategories(_categories);
  }

  Future<void> _renameCategory(String id, String name) async {
    setState(() {
      _categories = _categories
          .map((c) => c.id == id ? c.copyWith(name: name) : c)
          .toList();
    });
    await _storage.saveCategories(_categories);
  }

  Future<void> _deleteCategory(String id, String? moveToCategoryId) async {
    if (_categories.length <= 1) return;
    setState(() {
      if (moveToCategoryId != null) {
        _collectionItems = _collectionItems
            .map((i) => i.categoryId == id
                ? i.copyWith(categoryId: moveToCategoryId)
                : i)
            .toList();
      } else {
        _collectionItems =
            _collectionItems.where((i) => i.categoryId != id).toList();
      }
      _categories = _categories.where((c) => c.id != id).toList();
    });
    await _storage.saveCategories(_categories);
    await _storage.saveCollectionItems(_collectionItems);
  }

  @override
  Widget build(BuildContext context) {
    if (!_loaded) {
      return const SplashScreen();
    }

    final screens = [
      HomeScreen(
        tasks: _tasks,
        userName: _userName,
        onSaveUserName: _saveUserName,
        onToggle: _toggleTask,
        onDelete: _deleteTask,
        onClearCompleted: _clearCompleted,
        onMoveToToday: _moveToToday,
        onAddTask: _addTask,
        onEditTask: _editTask,
      ),
      CaptureScreen(
        apiKey: _apiKey,
        model: _model,
        onSaveTasks: _addTasksBulk,
        onOpenSettings: () => setState(() => _tab = 4),
      ),
      ListsScreen(
        tasks: _tasks,
        pinnedListName: _pinnedListName,
        highlightListName: _highlightListName,
        onPinList: _pinListToWidget,
        onToggle: _toggleTask,
        onDelete: _deleteTask,
        onDeleteGroup: _deleteGroup,
        onClearCompleted: _clearCompleted,
        onRenameGroup: _renameGroup,
        onAddTask: _addTask,
        onEditTask: _editTask,
        onOpenCapture: () => setState(() => _tab = 1),
      ),
      CollectionScreen(
        categories: _categories,
        items: _collectionItems,
        onAddItem: _addCollectionItem,
        onUpdateItem: _updateCollectionItem,
        onDeleteItem: _deleteCollectionItem,
        onCreateCategory: _createCategory,
        onRenameCategory: _renameCategory,
        onDeleteCategory: _deleteCategory,
      ),
      SettingsScreen(
        apiKey: _apiKey,
        model: _model,
        userName: _userName,
        themeMode: widget.themeMode,
        taskCount: _tasks.length,
        collectionCount: _collectionItems.length,
        onSaveUserName: _saveUserName,
        onSaveConfig: (key, model) async {
          await _storage.saveApiKey(key);
          await _storage.saveModel(model);
          setState(() {
            _apiKey = key;
            _model = model;
          });
        },
        onChangeTheme: widget.onChangeTheme,
        onExportJson: () => _storage.exportAllJson(
          tasks: _tasks,
          categories: _categories,
          collectionItems: _collectionItems,
          themeMode: widget.themeMode,
        ),
        onImportJson: (raw) async {
          final result = _storage.parseImportJson(raw);
          setState(() {
            _tasks = result.tasks;
            if (result.categories != null && result.categories!.isNotEmpty) {
              _categories = result.categories!;
            }
            if (result.collectionItems != null) {
              _collectionItems = result.collectionItems!;
            }
          });
          _persistAndSyncTasks();
          await _storage.saveCategories(_categories);
          await _storage.saveCollectionItems(_collectionItems);
          return 'Imported ${_tasks.length} task(s) and ${result.collectionItems?.length ?? 0} collection item(s).';
        },
        onClearTasks: () async {
          setState(() => _tasks = []);
          _persistAndSyncTasks();
        },
        onClearCollection: () async {
          setState(() => _collectionItems = []);
          await _storage.saveCollectionItems([]);
        },
      ),
    ];

    return Scaffold(
      body: SafeArea(child: screens[_tab]),
      bottomNavigationBar: _PocketPlanBottomBar(
        currentTab: _tab,
        onSelectTab: (idx) => setState(() {
          _tab = idx;
          if (idx != 2) _highlightListName = null;
        }),
      ),
    );
  }
}

class _PocketPlanBottomBar extends StatelessWidget {
  final int currentTab;
  final ValueChanged<int> onSelectTab;

  const _PocketPlanBottomBar({
    required this.currentTab,
    required this.onSelectTab,
  });

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final bg = isDark ? const Color(0xFF0F172A) : Colors.white;
    final border = isDark ? const Color(0xFF1E293B) : const Color(0xFFE2E8F0);
    final bottomInset = MediaQuery.of(context).padding.bottom;

    return Container(
      height: 70 + bottomInset,
      color: Colors.transparent,
      child: Stack(
        clipBehavior: Clip.none,
        alignment: Alignment.bottomCenter,
        children: [
          Container(
            height: 62 + bottomInset,
            padding: EdgeInsets.only(bottom: bottomInset),
            decoration: BoxDecoration(
              color: bg,
              border: Border(top: BorderSide(color: border)),
              boxShadow: [
                BoxShadow(
                  color: Colors.black.withValues(alpha: isDark ? 0.35 : 0.06),
                  blurRadius: 16,
                  offset: const Offset(0, -4),
                ),
              ],
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceAround,
              children: [
                _navItem(
                  context: context,
                  tabIndex: 0,
                  icon: Icons.dashboard_outlined,
                  activeIcon: Icons.dashboard,
                  label: 'Home',
                ),
                _navItem(
                  context: context,
                  tabIndex: 2,
                  icon: Icons.folder_outlined,
                  activeIcon: Icons.folder_rounded,
                  label: 'Lists',
                ),
                const SizedBox(width: 66), // center raised Scan button space
                _navItem(
                  context: context,
                  tabIndex: 3,
                  icon: Icons.bookmark_border,
                  activeIcon: Icons.bookmark,
                  label: 'Saved',
                ),
                _navItem(
                  context: context,
                  tabIndex: 4,
                  icon: Icons.settings_outlined,
                  activeIcon: Icons.settings,
                  label: 'Settings',
                ),
              ],
            ),
          ),
          // Raised center circular Scan button
          Positioned(
            bottom: 18 + bottomInset,
            child: GestureDetector(
              onTap: () => onSelectTab(1),
              child: Container(
                width: 60,
                height: 60,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  gradient: const LinearGradient(
                    colors: [
                      Color(0xFF4F46E5),
                      Color(0xFF7C3AED),
                      Color(0xFFC026D3),
                    ],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  border: Border.all(color: bg, width: 4),
                  boxShadow: [
                    BoxShadow(
                      color: const Color(0xFF6366F1).withValues(
                        alpha: currentTab == 1 ? 0.55 : 0.35,
                      ),
                      blurRadius: currentTab == 1 ? 18 : 12,
                      offset: const Offset(0, 5),
                    ),
                  ],
                ),
                child: const Icon(
                  Icons.auto_awesome_rounded,
                  color: Colors.white,
                  size: 27,
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }

  Widget _navItem({
    required BuildContext context,
    required int tabIndex,
    required IconData icon,
    required IconData activeIcon,
    required String label,
  }) {
    final active = currentTab == tabIndex;
    final activeColor = const Color(0xFF6366F1);
    final inactiveColor = Theme.of(context).colorScheme.onSurfaceVariant;

    return InkWell(
      borderRadius: BorderRadius.circular(12),
      onTap: () => onSelectTab(tabIndex),
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              active ? activeIcon : icon,
              size: 23,
              color: active ? activeColor : inactiveColor,
            ),
            const SizedBox(height: 2),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                fontWeight: active ? FontWeight.w700 : FontWeight.w500,
                color: active ? activeColor : inactiveColor,
              ),
            ),
          ],
        ),
      ),
    );
  }
}

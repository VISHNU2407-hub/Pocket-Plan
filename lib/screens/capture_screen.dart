import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import '../models/task.dart';
import '../services/groq_service.dart';
import '../theme/group_theme.dart';

class CaptureScreen extends StatefulWidget {
  final String apiKey;
  final String model;
  final void Function(List<TaskItem> newTasks) onSaveTasks;
  final VoidCallback onOpenSettings;

  const CaptureScreen({
    super.key,
    required this.apiKey,
    required this.model,
    required this.onSaveTasks,
    required this.onOpenSettings,
  });

  @override
  State<CaptureScreen> createState() => _CaptureScreenState();
}

class _CaptureScreenState extends State<CaptureScreen> {
  final _picker = ImagePicker();
  final _groq = GroqService();
  final _textCtrl = TextEditingController();
  final _hintCtrl = TextEditingController();

  final List<Uint8List> _images = [];
  List<ReviewGroup> _groups = [];
  String? _summary;
  String? _error;
  bool _extracting = false;

  bool get _hasInput => _images.isNotEmpty || _textCtrl.text.trim().isNotEmpty;

  @override
  void dispose() {
    _textCtrl.dispose();
    _hintCtrl.dispose();
    super.dispose();
  }

  Future<void> _pickImages() async {
    final picked = await _picker.pickMultiImage(
      maxWidth: 1280,
      maxHeight: 1280,
      imageQuality: 68,
    );
    if (picked.isEmpty) return;
    final remaining = 3 - _images.length;
    if (remaining <= 0) {
      setState(() => _error = 'You can attach up to 3 images per extraction.');
      return;
    }
    final toAdd = picked.take(remaining);
    for (final file in toAdd) {
      final bytes = await file.readAsBytes();
      _images.add(bytes);
    }
    setState(() => _error = null);
  }

  Future<void> _extract() async {
    if (!_hasInput) return;
    FocusScope.of(context).unfocus();
    setState(() {
      _extracting = true;
      _error = null;
      _summary = null;
      _groups = [];
    });
    try {
      final result = await _groq.extractTasks(
        apiKey: widget.apiKey,
        model: widget.model,
        imageBytesList: _images,
        textInput: _textCtrl.text,
        userHint: _hintCtrl.text,
      );
      setState(() {
        _summary = result.contextSummary;
        _groups = result.groups;
      });
    } catch (e) {
      setState(() => _error = e.toString().replaceFirst('Exception: ', ''));
    } finally {
      if (mounted) setState(() => _extracting = false);
    }
  }

  void _resetAll() {
    setState(() {
      _images.clear();
      _groups = [];
      _summary = null;
      _error = null;
      _textCtrl.clear();
      _hintCtrl.clear();
    });
  }

  void _setAllScope(TaskScope scope) {
    setState(() {
      for (final g in _groups) {
        for (final item in g.items) {
          item.scope = scope;
        }
      }
    });
  }

  void _setGroupScope(ReviewGroup group, TaskScope scope) {
    setState(() {
      for (final item in group.items) {
        item.scope = scope;
      }
    });
  }

  void _saveSelected() {
    final now = DateTime.now();
    final today = todayDateString();
    final created = <TaskItem>[];

    for (final g in _groups) {
      final trimmedGroup = g.name.trim().isEmpty ? 'General' : g.name.trim();
      for (final item in g.items) {
        if (!item.selected || item.title.trim().isEmpty) continue;
        final resolvedGroup = item.scope == TaskScope.daily
            ? 'Daily'
            : item.scope == TaskScope.today
                ? 'Today'
                : trimmedGroup;
        created.add(
          TaskItem(
            id: '${now.microsecondsSinceEpoch}_${item.id}',
            title: item.title.trim(),
            group: resolvedGroup,
            category: item.category,
            priority: item.priority,
            scope: item.scope,
            scheduledDate: item.scope == TaskScope.today ? today : null,
            dueDate: item.dueDate,
            notes: item.notes,
            createdAt: now,
          ),
        );
      }
    }

    if (created.isEmpty) return;
    widget.onSaveTasks(created);
    _resetAll();
  }

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final totalItems = _groups.fold<int>(0, (sum, g) => sum + g.items.length);
    final selectedCount = _groups.fold<int>(
      0,
      (sum, g) => sum + g.items.where((i) => i.selected && i.title.trim().isNotEmpty).length,
    );

    return Scaffold(
      appBar: AppBar(title: const Text('Create Tasks with AI')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          InkWell(
            onTap: _images.length >= 3 ? null : _pickImages,
            borderRadius: BorderRadius.circular(20),
            child: Container(
              padding: const EdgeInsets.all(22),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(20),
                border: Border.all(
                  color: Theme.of(context).colorScheme.primary.withValues(alpha: 0.4),
                  width: 1.5,
                ),
                color: Theme.of(context)
                    .colorScheme
                    .primaryContainer
                    .withValues(alpha: 0.25),
              ),
              child: Column(
                children: [
                  Icon(
                    Icons.add_photo_alternate_outlined,
                    size: 36,
                    color: Theme.of(context).colorScheme.primary,
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Add Images (optional, up to 3)',
                    style: TextStyle(fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 4),
                  Text(
                    'Notes, screenshots, timetables, priority matrix',
                    style: TextStyle(
                      fontSize: 12,
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                    ),
                  ),
                ],
              ),
            ),
          ),
          if (_images.isNotEmpty) ...[
            const SizedBox(height: 12),
            SizedBox(
              height: 100,
              child: ListView.separated(
                scrollDirection: Axis.horizontal,
                itemCount: _images.length,
                separatorBuilder: (_, __) => const SizedBox(width: 8),
                itemBuilder: (context, idx) => Stack(
                  children: [
                    ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: Image.memory(
                        _images[idx],
                        width: 100,
                        height: 100,
                        fit: BoxFit.cover,
                      ),
                    ),
                    Positioned(
                      top: 4,
                      right: 4,
                      child: GestureDetector(
                        onTap: () => setState(() => _images.removeAt(idx)),
                        child: Container(
                          padding: const EdgeInsets.all(4),
                          decoration: const BoxDecoration(
                            color: Colors.black54,
                            shape: BoxShape.circle,
                          ),
                          child: const Icon(Icons.close, size: 14, color: Colors.white),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ],
          const SizedBox(height: 14),
          TextField(
            controller: _textCtrl,
            minLines: 4,
            maxLines: 8,
            onChanged: (_) => setState(() {}),
            decoration: InputDecoration(
              labelText: 'Paste text or description (optional)',
              hintText:
                  'Paste assignment details, WhatsApp message, syllabus, or list of tasks...',
              alignLabelWithHint: true,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(16),
              ),
              suffixIcon: _textCtrl.text.isNotEmpty
                  ? IconButton(
                      tooltip: 'Clear text',
                      icon: const Icon(Icons.clear),
                      onPressed: () {
                        _textCtrl.clear();
                        setState(() {});
                      },
                    )
                  : null,
            ),
          ),
          if (_hasInput) ...[
            const SizedBox(height: 12),
            TextField(
              controller: _hintCtrl,
              decoration: InputDecoration(
                labelText: 'Optional instruction',
                hintText: 'e.g. Put all in ML Projects or mark as Daily',
                border: OutlineInputBorder(
                  borderRadius: BorderRadius.circular(16),
                ),
              ),
            ),
            const SizedBox(height: 12),
            FilledButton.icon(
              onPressed: _extracting ? null : _extract,
              icon: _extracting
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.auto_awesome),
              label: Text(
                _extracting
                    ? 'Creating tasks...'
                    : _images.isNotEmpty && _textCtrl.text.trim().isNotEmpty
                        ? 'Extract Tasks from Image & Text'
                        : _images.isNotEmpty
                            ? 'Extract Tasks from Image(s)'
                            : 'Extract Tasks from Text',
              ),
            ),
          ],
          if (_error != null) ...[
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(12),
              decoration: BoxDecoration(
                color: Colors.red.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(12),
                border: Border.all(color: Colors.red.withValues(alpha: 0.3)),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(_error!, style: const TextStyle(color: Colors.red)),
                  if (_error!.toLowerCase().contains('groq_api_key')) ...[
                    const SizedBox(height: 8),
                    FilledButton.tonal(
                      onPressed: widget.onOpenSettings,
                      child: const Text('Open Settings'),
                    ),
                  ],
                ],
              ),
            ),
          ],
          if (_summary != null) ...[
            const SizedBox(height: 16),
            Container(
              padding: const EdgeInsets.all(14),
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(16),
                color: Theme.of(context)
                    .colorScheme
                    .primaryContainer
                    .withValues(alpha: 0.35),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Found $totalItems task(s) in ${_groups.length} group(s)',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 2),
                  Text(_summary!, style: const TextStyle(fontSize: 12)),
                  const SizedBox(height: 10),
                  Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      const Text(
                        'Send all to:',
                        style: TextStyle(fontSize: 12, fontWeight: FontWeight.w500),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.repeat, size: 14),
                        label: const Text('Daily'),
                        onPressed: () => _setAllScope(TaskScope.daily),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.wb_sunny_outlined, size: 14),
                        label: const Text('Today'),
                        onPressed: () => _setAllScope(TaskScope.today),
                      ),
                      ActionChip(
                        avatar: const Icon(Icons.folder_outlined, size: 14),
                        label: const Text('List'),
                        onPressed: () => _setAllScope(TaskScope.list),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      OutlinedButton.icon(
                        onPressed: _resetAll,
                        icon: const Icon(Icons.refresh, size: 16),
                        label: const Text('Start Over'),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton.icon(
                          onPressed: selectedCount == 0 ? null : _saveSelected,
                          icon: const Icon(Icons.check, size: 16),
                          label: Text('Save $selectedCount Task(s)'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            const SizedBox(height: 12),
            for (var i = 0; i < _groups.length; i++) ...[
              _ReviewGroupCard(
                key: ValueKey(_groups[i].groupId),
                group: _groups[i],
                palette: getGroupPalette(_groups[i].name, i),
                isDark: isDark,
                onChanged: () => setState(() {}),
                onScopeChanged: (s) => _setGroupScope(_groups[i], s),
                onRemoveItem: (item) => setState(() {
                  _groups[i].items.remove(item);
                  if (_groups[i].items.isEmpty) _groups.removeAt(i);
                }),
              ),
              const SizedBox(height: 12),
            ],
          ],
        ],
      ),
    );
  }
}

class _ReviewGroupCard extends StatefulWidget {
  final ReviewGroup group;
  final GroupPalette palette;
  final bool isDark;
  final VoidCallback onChanged;
  final void Function(TaskScope scope) onScopeChanged;
  final void Function(ReviewItem item) onRemoveItem;

  const _ReviewGroupCard({
    super.key,
    required this.group,
    required this.palette,
    required this.isDark,
    required this.onChanged,
    required this.onScopeChanged,
    required this.onRemoveItem,
  });

  @override
  State<_ReviewGroupCard> createState() => _ReviewGroupCardState();
}

class _ReviewGroupCardState extends State<_ReviewGroupCard> {
  late final TextEditingController _nameCtrl;

  @override
  void initState() {
    super.initState();
    _nameCtrl = TextEditingController(text: widget.group.name);
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final g = widget.group;
    final palette = widget.palette;
    final firstScope = g.items.isNotEmpty ? g.items.first.scope : TaskScope.list;
    final allSameScope = g.items.every((i) => i.scope == firstScope);

    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: widget.isDark ? palette.cardBgDark : palette.cardBgLight,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(
          color: widget.isDark ? palette.borderDark : palette.borderLight,
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Container(
                width: 10,
                height: 10,
                decoration: BoxDecoration(
                  color: palette.accent,
                  shape: BoxShape.circle,
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                child: TextField(
                  controller: _nameCtrl,
                  onChanged: (v) {
                    g.name = v;
                  },
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 14,
                    color: palette.accent,
                  ),
                  decoration: const InputDecoration(
                    isDense: true,
                    border: InputBorder.none,
                    hintText: 'Group name...',
                  ),
                ),
              ),
              Text(
                '${g.items.where((i) => i.selected).length}/${g.items.length}',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w600,
                  color: palette.accent,
                ),
              ),
            ],
          ),
          const SizedBox(height: 6),
          Wrap(
            spacing: 6,
            children: [
              for (final entry in const [
                (TaskScope.daily, 'Daily'),
                (TaskScope.today, 'Today'),
                (TaskScope.list, 'List'),
              ])
                ChoiceChip(
                  visualDensity: VisualDensity.compact,
                  label: Text(entry.$2, style: const TextStyle(fontSize: 11)),
                  selected: allSameScope && firstScope == entry.$1,
                  onSelected: (_) => widget.onScopeChanged(entry.$1),
                ),
            ],
          ),
          const SizedBox(height: 4),
          for (final item in g.items)
            Row(
              children: [
                Checkbox(
                  value: item.selected,
                  activeColor: palette.accent,
                  onChanged: (v) {
                    item.selected = v ?? false;
                    widget.onChanged();
                  },
                ),
                Expanded(
                  child: TextFormField(
                    initialValue: item.title,
                    onChanged: (v) => item.title = v,
                    style: const TextStyle(fontSize: 14),
                    decoration: const InputDecoration(
                      isDense: true,
                      border: InputBorder.none,
                    ),
                  ),
                ),
                IconButton(
                  visualDensity: VisualDensity.compact,
                  icon: const Icon(Icons.close, size: 16),
                  onPressed: () => widget.onRemoveItem(item),
                ),
              ],
            ),
        ],
      ),
    );
  }
}

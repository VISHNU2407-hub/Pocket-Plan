import 'dart:convert';
import 'dart:typed_data';
import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';
import 'package:url_launcher/url_launcher.dart';
import '../models/collection.dart';

enum _CollectionSort { recent, alphaAsc, alphaDesc }

class CollectionScreen extends StatefulWidget {
  final List<CollectionCategory> categories;
  final List<CollectionItem> items;
  final Future<void> Function(CollectionItem item) onAddItem;
  final Future<void> Function(CollectionItem item) onUpdateItem;
  final Future<void> Function(String id) onDeleteItem;
  final Future<void> Function(String name) onCreateCategory;
  final Future<void> Function(String id, String name) onRenameCategory;
  final Future<void> Function(String id, String? moveToCategoryId)
      onDeleteCategory;

  const CollectionScreen({
    super.key,
    required this.categories,
    required this.items,
    required this.onAddItem,
    required this.onUpdateItem,
    required this.onDeleteItem,
    required this.onCreateCategory,
    required this.onRenameCategory,
    required this.onDeleteCategory,
  });

  @override
  State<CollectionScreen> createState() => _CollectionScreenState();
}

class _CollectionScreenState extends State<CollectionScreen> {
  final _picker = ImagePicker();
  final Map<String, Uint8List> _decodedImageCache = {};
  String _search = '';
  String _categoryFilter = 'all';
  CollectionStatus? _statusFilter;
  _CollectionSort _sort = _CollectionSort.recent;

  Uint8List _decodeCached(String key, String base64Str) {
    return _decodedImageCache.putIfAbsent(key, () => base64Decode(base64Str));
  }

  void _snack(String msg, {bool isError = false}) {
    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(msg),
        backgroundColor: isError ? Colors.red.shade700 : null,
      ),
    );
  }

  Future<void> _openUrl(String rawUrl) async {
    final safe = getSafeExternalUrl(rawUrl);
    if (safe == null) {
      _snack('Invalid link.', isError: true);
      return;
    }
    final ok = await launchUrl(
      Uri.parse(safe),
      mode: LaunchMode.externalApplication,
    );
    if (!ok) _snack('Could not open link.', isError: true);
  }

  Future<void> _showItemModal({CollectionItem? existing}) async {
    if (existing == null && widget.categories.isEmpty) {
      _snack('Create a category first to save items.');
      await _showCategoriesModal();
      return;
    }
    final titleCtrl = TextEditingController(text: existing?.title ?? '');
    final urlCtrl = TextEditingController(text: existing?.url ?? '');
    final descCtrl = TextEditingController(text: existing?.description ?? '');
    final tagCtrl = TextEditingController();

    var categoryId = existing?.categoryId ??
        (_categoryFilter != 'all' &&
                widget.categories.any((c) => c.id == _categoryFilter)
            ? _categoryFilter
            : (widget.categories.isNotEmpty ? widget.categories.first.id : ''));
    var status = existing?.status ?? CollectionStatus.notStarted;
    var tags = List<String>.from(existing?.tags ?? []);
    String? imageBase64 = existing?.imageBase64;
    String? error;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          void addTagsFromInput() {
            final parts = tagCtrl.text
                .split(',')
                .map((e) => e.trim())
                .where((e) => e.isNotEmpty);
            for (final p in parts) {
              if (!tags.any((t) => t.toLowerCase() == p.toLowerCase())) {
                tags.add(p);
              }
            }
            tagCtrl.clear();
            setModalState(() {});
          }

          return Padding(
            padding: EdgeInsets.fromLTRB(
              16,
              16,
              16,
              MediaQuery.of(ctx).viewInsets.bottom + 16,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        existing == null
                            ? 'Add to My Collection'
                            : 'Edit Collection Item',
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.bold,
                        ),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  if (error != null) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: Colors.red.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: Text(error!, style: const TextStyle(color: Colors.red, fontSize: 12)),
                    ),
                  ],
                  TextField(
                    controller: titleCtrl,
                    decoration: const InputDecoration(
                      labelText: 'Title *',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: urlCtrl,
                    keyboardType: TextInputType.url,
                    decoration: const InputDecoration(
                      labelText: 'URL (optional)',
                      hintText: 'youtube.com/..., instagram.com/..., article',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonFormField<String>(
                          isExpanded: true,
                          initialValue: widget.categories.any((c) => c.id == categoryId)
                              ? categoryId
                              : null,
                          decoration: const InputDecoration(
                            labelText: 'Category',
                            border: OutlineInputBorder(),
                          ),
                          items: widget.categories
                              .map((c) => DropdownMenuItem(
                                    value: c.id,
                                    child: Text(c.name, overflow: TextOverflow.ellipsis),
                                  ))
                              .toList(),
                          onChanged: (v) {
                            if (v != null) setModalState(() => categoryId = v);
                          },
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: DropdownButtonFormField<CollectionStatus>(
                          isExpanded: true,
                          initialValue: status,
                          decoration: const InputDecoration(
                            labelText: 'Status',
                            border: OutlineInputBorder(),
                          ),
                          items: CollectionStatus.values
                              .map((s) => DropdownMenuItem(
                                    value: s,
                                    child: Text(s.label),
                                  ))
                              .toList(),
                          onChanged: (v) {
                            if (v != null) setModalState(() => status = v);
                          },
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: descCtrl,
                    maxLines: 3,
                    decoration: const InputDecoration(
                      labelText: 'Notes / Description (optional)',
                      border: OutlineInputBorder(),
                    ),
                  ),
                  const SizedBox(height: 10),
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: tagCtrl,
                          onSubmitted: (_) => addTagsFromInput(),
                          decoration: const InputDecoration(
                            isDense: true,
                            labelText: 'Tags (comma separated)',
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      OutlinedButton(
                        onPressed: addTagsFromInput,
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                  if (tags.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    Wrap(
                      spacing: 6,
                      runSpacing: 4,
                      children: tags
                          .map(
                            (tag) => InputChip(
                              label: Text('#$tag', style: const TextStyle(fontSize: 12)),
                              onDeleted: () => setModalState(() => tags.remove(tag)),
                            ),
                          )
                          .toList(),
                    ),
                  ],
                  const SizedBox(height: 10),
                  if (imageBase64 != null)
                    Stack(
                      children: [
                        ClipRRect(
                          borderRadius: BorderRadius.circular(12),
                          child: Image.memory(
                            base64Decode(imageBase64!),
                            height: 160,
                            width: double.infinity,
                            fit: BoxFit.cover,
                          ),
                        ),
                        Positioned(
                          top: 8,
                          right: 8,
                          child: IconButton.filled(
                            style: IconButton.styleFrom(backgroundColor: Colors.black54),
                            icon: const Icon(Icons.delete_outline, color: Colors.white),
                            onPressed: () => setModalState(() => imageBase64 = null),
                          ),
                        ),
                      ],
                    )
                  else
                    OutlinedButton.icon(
                      onPressed: () async {
                        final file = await _picker.pickImage(
                          source: ImageSource.gallery,
                          maxWidth: 1024,
                          maxHeight: 1024,
                          imageQuality: 65,
                        );
                        if (file == null) return;
                        final bytes = await file.readAsBytes();
                        setModalState(() => imageBase64 = base64Encode(bytes));
                      },
                      icon: const Icon(Icons.add_photo_alternate_outlined),
                      label: const Text('Attach Image / Screenshot'),
                    ),
                  const SizedBox(height: 14),
                  FilledButton(
                    onPressed: () async {
                      final trimmedTitle = titleCtrl.text.trim();
                      if (trimmedTitle.isEmpty) {
                        setModalState(() => error = 'Title is required.');
                        return;
                      }
                      final rawUrl = urlCtrl.text.trim();
                      if (rawUrl.isNotEmpty && !isValidHttpUrl(rawUrl)) {
                        setModalState(() => error = 'Enter a valid link (e.g. youtube.com/...).');
                        return;
                      }
                      if (categoryId.isEmpty) {
                        setModalState(() => error = 'Select a category.');
                        return;
                      }
                      if (tagCtrl.text.trim().isNotEmpty) addTagsFromInput();

                      final normalizedUrl =
                          rawUrl.isNotEmpty ? normalizeHttpUrl(rawUrl) : null;
                      final now = DateTime.now();

                      if (existing == null) {
                        await widget.onAddItem(
                          CollectionItem(
                            id: 'col_${now.microsecondsSinceEpoch}',
                            title: trimmedTitle,
                            url: normalizedUrl,
                            description: descCtrl.text.trim().isEmpty
                                ? null
                                : descCtrl.text.trim(),
                            imageBase64: imageBase64,
                            categoryId: categoryId,
                            tags: tags,
                            status: status,
                            createdAt: now,
                            updatedAt: now,
                          ),
                        );
                        _snack('Saved to My Collection.');
                      } else {
                        await widget.onUpdateItem(
                          existing.copyWith(
                            title: trimmedTitle,
                            url: normalizedUrl,
                            clearUrl: normalizedUrl == null,
                            description: descCtrl.text.trim().isEmpty
                                ? null
                                : descCtrl.text.trim(),
                            clearDescription: descCtrl.text.trim().isEmpty,
                            imageBase64: imageBase64,
                            clearImage: imageBase64 == null,
                            categoryId: categoryId,
                            tags: tags,
                            status: status,
                            updatedAt: now,
                          ),
                        );
                        _snack('Collection item updated.');
                      }
                      if (ctx.mounted) Navigator.pop(ctx);
                    },
                    child: Text(existing == null ? 'Save Item' : 'Save Changes'),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  Future<void> _showCategoriesModal() async {
    final newCtrl = TextEditingController();
    String? error;

    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setModalState) {
          final cats = widget.categories;
          return Padding(
            padding: EdgeInsets.fromLTRB(
              16,
              16,
              16,
              MediaQuery.of(ctx).viewInsets.bottom + 16,
            ),
            child: SingleChildScrollView(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      const Text(
                        'Manage Categories',
                        style: TextStyle(fontSize: 17, fontWeight: FontWeight.bold),
                      ),
                      IconButton(
                        icon: const Icon(Icons.close),
                        onPressed: () => Navigator.pop(ctx),
                      ),
                    ],
                  ),
                  if (error != null) ...[
                    Container(
                      margin: const EdgeInsets.only(bottom: 10),
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: Colors.red.withValues(alpha: 0.1),
                        borderRadius: BorderRadius.circular(8),
                      ),
                      child: Text(error!, style: const TextStyle(color: Colors.red, fontSize: 12)),
                    ),
                  ],
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: newCtrl,
                          decoration: const InputDecoration(
                            isDense: true,
                            hintText: 'New category name...',
                            border: OutlineInputBorder(),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      FilledButton(
                        onPressed: () async {
                          final name = newCtrl.text.trim();
                          if (name.isEmpty) {
                            setModalState(() => error = 'Enter a category name.');
                            return;
                          }
                          if (cats.any((c) => c.name.toLowerCase() == name.toLowerCase())) {
                            setModalState(() => error = 'Category "$name" already exists.');
                            return;
                          }
                          await widget.onCreateCategory(name);
                          newCtrl.clear();
                          setModalState(() => error = null);
                        },
                        child: const Text('Add'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  if (cats.isEmpty)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: 12),
                      child: Text(
                        'No categories yet. Type a name above and tap Add to create your own!',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 13, color: Colors.grey),
                      ),
                    ),
                  for (final cat in cats) ...[
                    Builder(builder: (context) {
                      final count =
                          widget.items.where((i) => i.categoryId == cat.id).length;
                      return ListTile(
                        dense: true,
                        contentPadding: EdgeInsets.zero,
                        title: Text('${cat.name} ($count)'),
                        trailing: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            IconButton(
                              icon: const Icon(Icons.edit_outlined, size: 18),
                              onPressed: () async {
                                final ctrl = TextEditingController(text: cat.name);
                                final renamed = await showDialog<String>(
                                  context: ctx,
                                  builder: (dCtx) => AlertDialog(
                                    title: const Text('Rename Category'),
                                    content: TextField(
                                      controller: ctrl,
                                      autofocus: true,
                                      decoration: const InputDecoration(
                                        border: OutlineInputBorder(),
                                      ),
                                    ),
                                    actions: [
                                      TextButton(
                                        onPressed: () => Navigator.pop(dCtx),
                                        child: const Text('Cancel'),
                                      ),
                                      FilledButton(
                                        onPressed: () =>
                                            Navigator.pop(dCtx, ctrl.text.trim()),
                                        child: const Text('Save'),
                                      ),
                                    ],
                                  ),
                                );
                                if (renamed == null ||
                                    renamed.isEmpty ||
                                    renamed == cat.name) {
                                  return;
                                }
                                if (cats.any((c) =>
                                    c.id != cat.id &&
                                    c.name.toLowerCase() ==
                                        renamed.toLowerCase())) {
                                  setModalState(() =>
                                      error = 'Category "$renamed" already exists.');
                                  return;
                                }
                                await widget.onRenameCategory(cat.id, renamed);
                                setModalState(() => error = null);
                              },
                            ),
                            IconButton(
                              icon: const Icon(Icons.delete_outline, size: 18),
                              onPressed: cats.length <= 1
                                  ? null
                                  : () async {
                                      final others =
                                          cats.where((c) => c.id != cat.id).toList();
                                      var moveTarget = others.first.id;
                                      final choice = await showDialog<String>(
                                        context: ctx,
                                        builder: (dCtx) => StatefulBuilder(
                                          builder: (dCtx, setDCtx) => AlertDialog(
                                            title: Text('Delete "${cat.name}"?'),
                                            content: count > 0
                                                ? Column(
                                                    mainAxisSize: MainAxisSize.min,
                                                    crossAxisAlignment:
                                                        CrossAxisAlignment.start,
                                                    children: [
                                                      Text(
                                                        'Has $count saved item(s). Move them or delete too?',
                                                      ),
                                                      const SizedBox(height: 10),
                                                      DropdownButtonFormField<String>(
                                                        isExpanded: true,
                                                        initialValue: moveTarget,
                                                        items: others
                                                            .map((o) =>
                                                                DropdownMenuItem(
                                                                  value: o.id,
                                                                  child: Text(o.name),
                                                                ))
                                                            .toList(),
                                                        onChanged: (v) {
                                                          if (v != null) {
                                                            setDCtx(() =>
                                                                moveTarget = v);
                                                          }
                                                        },
                                                      ),
                                                    ],
                                                  )
                                                : const Text(
                                                    'This category is empty.',
                                                  ),
                                            actions: [
                                              TextButton(
                                                onPressed: () =>
                                                    Navigator.pop(dCtx),
                                                child: const Text('Cancel'),
                                              ),
                                              if (count > 0)
                                                FilledButton(
                                                  onPressed: () => Navigator.pop(
                                                      dCtx, 'move'),
                                                  child:
                                                      const Text('Move & Delete'),
                                                ),
                                              FilledButton(
                                                style: FilledButton.styleFrom(
                                                  backgroundColor: Colors.red,
                                                ),
                                                onPressed: () => Navigator.pop(
                                                    dCtx, 'delete_all'),
                                                child: Text(
                                                  count > 0
                                                      ? 'Delete Items'
                                                      : 'Delete',
                                                ),
                                              ),
                                            ],
                                          ),
                                        ),
                                      );
                                      if (choice == null) return;
                                      await widget.onDeleteCategory(
                                        cat.id,
                                        choice == 'move' ? moveTarget : null,
                                      );
                                      if (_categoryFilter == cat.id) {
                                        setState(() => _categoryFilter = 'all');
                                      }
                                      setModalState(() => error = null);
                                    },
                            ),
                          ],
                        ),
                      );
                    }),
                  ],
                ],
              ),
            ),
          );
        },
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final cats = widget.categories;
    final items = widget.items;
    final catMap = {for (final c in cats) c.id: c.name};

    final notStarted =
        items.where((i) => i.status == CollectionStatus.notStarted).length;
    final inProgress =
        items.where((i) => i.status == CollectionStatus.inProgress).length;
    final completed =
        items.where((i) => i.status == CollectionStatus.completed).length;

    final query = _search.trim().toLowerCase();
    final filtered = items.where((item) {
      if (_categoryFilter != 'all' && item.categoryId != _categoryFilter) {
        return false;
      }
      if (_statusFilter != null && item.status != _statusFilter) return false;
      if (query.isNotEmpty) {
        final inTitle = item.title.toLowerCase().contains(query);
        final inDesc = (item.description ?? '').toLowerCase().contains(query);
        final inTags = item.tags.any((t) => t.toLowerCase().contains(query));
        final inUrl = (item.url ?? '').toLowerCase().contains(query);
        return inTitle || inDesc || inTags || inUrl;
      }
      return true;
    }).toList();

    filtered.sort((a, b) {
      switch (_sort) {
        case _CollectionSort.alphaAsc:
          return a.title.toLowerCase().compareTo(b.title.toLowerCase());
        case _CollectionSort.alphaDesc:
          return b.title.toLowerCase().compareTo(a.title.toLowerCase());
        case _CollectionSort.recent:
          return b.createdAt.compareTo(a.createdAt);
      }
    });

    return Scaffold(
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () => _showItemModal(),
        icon: const Icon(Icons.add),
        label: const Text('Add Item'),
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 16, 16, 96),
        children: [
          // Hero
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
            ),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'My Collection',
                        style: TextStyle(
                          fontSize: 23,
                          fontWeight: FontWeight.bold,
                          color: Colors.white,
                        ),
                      ),
                      SizedBox(height: 4),
                      Text(
                        'Reels, videos, links, screenshots & notes — saved offline.',
                        style: TextStyle(fontSize: 12, color: Color(0xFFE0E7FF)),
                      ),
                    ],
                  ),
                ),
                FilledButton.tonalIcon(
                  style: FilledButton.styleFrom(
                    backgroundColor: Colors.white,
                    foregroundColor: const Color(0xFF4338CA),
                  ),
                  onPressed: _showCategoriesModal,
                  icon: const Icon(Icons.folder_copy_outlined, size: 16),
                  label: const Text('Categories'),
                ),
              ],
            ),
          ),

          const SizedBox(height: 12),

          // Live Dashboard Metrics
          Row(
            children: [
              _statTile('Total', items.length, const Color(0xFF4F46E5),
                  () => setState(() => _statusFilter = null)),
              const SizedBox(width: 8),
              _statTile('New', notStarted, const Color(0xFF64748B),
                  () => setState(() => _statusFilter = CollectionStatus.notStarted)),
              const SizedBox(width: 8),
              _statTile('Active', inProgress, const Color(0xFFD97706),
                  () => setState(() => _statusFilter = CollectionStatus.inProgress)),
              const SizedBox(width: 8),
              _statTile('Done', completed, const Color(0xFF059669),
                  () => setState(() => _statusFilter = CollectionStatus.completed)),
            ],
          ),

          const SizedBox(height: 12),

          // Category chips
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                Padding(
                  padding: const EdgeInsets.only(right: 6),
                  child: ChoiceChip(
                    label: Text('All (${items.length})'),
                    selected: _categoryFilter == 'all',
                    onSelected: (_) => setState(() => _categoryFilter = 'all'),
                  ),
                ),
                for (final c in cats)
                  Padding(
                    padding: const EdgeInsets.only(right: 6),
                    child: ChoiceChip(
                      label: Text(
                        '${c.name} (${items.where((i) => i.categoryId == c.id).length})',
                      ),
                      selected: _categoryFilter == c.id,
                      onSelected: (_) => setState(
                        () => _categoryFilter =
                            _categoryFilter == c.id ? 'all' : c.id,
                      ),
                    ),
                  ),
              ],
            ),
          ),

          const SizedBox(height: 10),

          // Search + Sort
          Row(
            children: [
              Expanded(
                child: TextField(
                  onChanged: (v) => setState(() => _search = v),
                  decoration: const InputDecoration(
                    isDense: true,
                    prefixIcon: Icon(Icons.search),
                    hintText: 'Search title, notes, tags...',
                    border: OutlineInputBorder(),
                  ),
                ),
              ),
              const SizedBox(width: 8),
              PopupMenuButton<_CollectionSort>(
                initialValue: _sort,
                onSelected: (s) => setState(() => _sort = s),
                icon: const Icon(Icons.sort),
                itemBuilder: (_) => const [
                  PopupMenuItem(
                    value: _CollectionSort.recent,
                    child: Text('Recently Added'),
                  ),
                  PopupMenuItem(
                    value: _CollectionSort.alphaAsc,
                    child: Text('A → Z'),
                  ),
                  PopupMenuItem(
                    value: _CollectionSort.alphaDesc,
                    child: Text('Z → A'),
                  ),
                ],
              ),
            ],
          ),

          const SizedBox(height: 14),

          if (items.isEmpty)
            const Padding(
              padding: EdgeInsets.all(32),
              child: Column(
                children: [
                  Icon(Icons.bookmark_border, size: 48, color: Colors.grey),
                  SizedBox(height: 10),
                  Text(
                    'Your collection is empty',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w600),
                  ),
                  SizedBox(height: 4),
                  Text(
                    'Tap + Add Item to save reels, links, screenshots, or notes.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: Colors.grey),
                  ),
                ],
              ),
            )
          else if (filtered.isEmpty)
            Padding(
              padding: const EdgeInsets.all(32),
              child: Column(
                children: [
                  const Text('No items match your filters.'),
                  TextButton(
                    onPressed: () => setState(() {
                      _search = '';
                      _categoryFilter = 'all';
                      _statusFilter = null;
                    }),
                    child: const Text('Reset filters'),
                  ),
                ],
              ),
            )
          else
            for (final item in filtered)
              Card(
                margin: const EdgeInsets.only(bottom: 12),
                clipBehavior: Clip.antiAlias,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (item.imageBase64 != null)
                      GestureDetector(
                        onTap: () => showDialog<void>(
                          context: context,
                          builder: (dCtx) => Dialog(
                            child: InteractiveViewer(
                              child: Image.memory(
                                _decodeCached(item.id, item.imageBase64!),
                              ),
                            ),
                          ),
                        ),
                        child: Image.memory(
                          _decodeCached(item.id, item.imageBase64!),
                          height: 170,
                          width: double.infinity,
                          fit: BoxFit.cover,
                          gaplessPlayback: true,
                        ),
                      ),
                    Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Text(
                                  item.title,
                                  style: const TextStyle(
                                    fontSize: 15,
                                    fontWeight: FontWeight.w700,
                                  ),
                                ),
                              ),
                              if (item.url != null)
                                IconButton(
                                  visualDensity: VisualDensity.compact,
                                  icon: const Icon(Icons.open_in_new, size: 18),
                                  onPressed: () => _openUrl(item.url!),
                                ),
                              IconButton(
                                visualDensity: VisualDensity.compact,
                                icon: const Icon(Icons.edit_outlined, size: 18),
                                onPressed: () => _showItemModal(existing: item),
                              ),
                              IconButton(
                                visualDensity: VisualDensity.compact,
                                icon: const Icon(Icons.delete_outline, size: 18),
                                onPressed: () async {
                                  final ok = await showDialog<bool>(
                                    context: context,
                                    builder: (dCtx) => AlertDialog(
                                      title: const Text('Delete item?'),
                                      content: Text('Delete "${item.title}"?'),
                                      actions: [
                                        TextButton(
                                          onPressed: () =>
                                              Navigator.pop(dCtx, false),
                                          child: const Text('Cancel'),
                                        ),
                                        FilledButton(
                                          onPressed: () =>
                                              Navigator.pop(dCtx, true),
                                          child: const Text('Delete'),
                                        ),
                                      ],
                                    ),
                                  );
                                  if (ok == true) {
                                    await widget.onDeleteItem(item.id);
                                    _snack('Item deleted.');
                                  }
                                },
                              ),
                            ],
                          ),
                          if (getUrlPlatform(item.url) != null) ...[
                            const SizedBox(height: 4),
                            Builder(builder: (context) {
                              final p = getUrlPlatform(item.url)!;
                              return InkWell(
                                onTap: () => _openUrl(item.url!),
                                child: Container(
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 8,
                                    vertical: 3,
                                  ),
                                  decoration: BoxDecoration(
                                    color: p.color.withValues(alpha: 0.12),
                                    borderRadius: BorderRadius.circular(6),
                                  ),
                                  child: Text(
                                    p.label,
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w600,
                                      color: p.color,
                                    ),
                                  ),
                                ),
                              );
                            }),
                          ],
                          if (item.description != null &&
                              item.description!.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Text(
                              item.description!,
                              maxLines: 3,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(fontSize: 13),
                            ),
                          ],
                          if (item.tags.isNotEmpty) ...[
                            const SizedBox(height: 8),
                            Wrap(
                              spacing: 6,
                              runSpacing: 4,
                              children: item.tags
                                  .map(
                                    (t) => ActionChip(
                                      visualDensity: VisualDensity.compact,
                                      label: Text(
                                        '#$t',
                                        style: const TextStyle(fontSize: 11),
                                      ),
                                      onPressed: () => setState(() {
                                        _search =
                                            _search.toLowerCase() == t.toLowerCase()
                                                ? ''
                                                : t;
                                      }),
                                    ),
                                  )
                                  .toList(),
                            ),
                          ],
                          const SizedBox(height: 10),
                          Row(
                            children: [
                              Expanded(
                                child: DropdownButtonFormField<CollectionStatus>(
                                  isDense: true,
                                  isExpanded: true,
                                  initialValue: item.status,
                                  decoration: const InputDecoration(
                                    isDense: true,
                                    contentPadding: EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 6,
                                    ),
                                    border: OutlineInputBorder(),
                                  ),
                                  items: CollectionStatus.values
                                      .map((s) => DropdownMenuItem(
                                            value: s,
                                            child: Text(
                                              s.label,
                                              style: TextStyle(
                                                fontSize: 12,
                                                fontWeight: FontWeight.w600,
                                                color: s.color,
                                              ),
                                            ),
                                          ))
                                      .toList(),
                                  onChanged: (v) {
                                    if (v != null) {
                                      widget.onUpdateItem(
                                        item.copyWith(status: v),
                                      );
                                    }
                                  },
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: DropdownButtonFormField<String>(
                                  isDense: true,
                                  isExpanded: true,
                                  initialValue: catMap.containsKey(item.categoryId)
                                      ? item.categoryId
                                      : null,
                                  decoration: const InputDecoration(
                                    isDense: true,
                                    contentPadding: EdgeInsets.symmetric(
                                      horizontal: 10,
                                      vertical: 6,
                                    ),
                                    border: OutlineInputBorder(),
                                  ),
                                  items: cats
                                      .map((c) => DropdownMenuItem(
                                            value: c.id,
                                            child: Text(
                                              c.name,
                                              overflow: TextOverflow.ellipsis,
                                              style: const TextStyle(fontSize: 12),
                                            ),
                                          ))
                                      .toList(),
                                  onChanged: (v) {
                                    if (v != null) {
                                      widget.onUpdateItem(
                                        item.copyWith(categoryId: v),
                                      );
                                    }
                                  },
                                ),
                              ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ),
        ],
      ),
    );
  }

  Widget _statTile(String label, int value, Color color, VoidCallback onTap) {
    return Expanded(
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 8),
          decoration: BoxDecoration(
            color: color.withValues(alpha: 0.1),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: color.withValues(alpha: 0.25)),
          ),
          child: Column(
            children: [
              Text(
                '$value',
                style: TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                  color: color,
                ),
              ),
              Text(
                label,
                style: TextStyle(
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  color: color,
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

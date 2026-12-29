import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/collection.dart';
import '../models/task.dart';

class StorageService {
  static const _tasksKey = 'aitodo_tasks_v2';
  static const _collectionItemsKey = 'aitodo_collection_items_v1';
  static const _collectionCatsKey = 'aitodo_collection_cats_v1';
  static const _apiKeyKey = 'aitodo_groq_api_key';
  static const _modelKey = 'aitodo_groq_model';
  static const _themeKey = 'aitodo_theme_mode';
  static const _userNameKey = 'pocketplan_user_name';
  static const defaultModel = 'qwen/qwen3.8-27b';

  // ---- Tasks ----
  Future<List<TaskItem>> loadTasks() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_tasksKey) ?? prefs.getString('aitodo_tasks_v1');
    if (raw == null || raw.isEmpty) return [];
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded
        .whereType<Map<String, dynamic>>()
        .map(TaskItem.fromJson)
        .toList();
  }

  Future<void> saveTasks(List<TaskItem> tasks) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _tasksKey,
      jsonEncode(tasks.map((t) => t.toJson()).toList()),
    );
  }

  // ---- Collection Categories ----
  Future<List<CollectionCategory>> loadCategories() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_collectionCatsKey);
    if (raw == null || raw.isEmpty) return [];
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded
        .whereType<Map<String, dynamic>>()
        .map(CollectionCategory.fromJson)
        .toList();
  }

  Future<void> saveCategories(List<CollectionCategory> categories) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _collectionCatsKey,
      jsonEncode(categories.map((c) => c.toJson()).toList()),
    );
  }

  // ---- Collection Items ----
  Future<List<CollectionItem>> loadCollectionItems() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_collectionItemsKey);
    if (raw == null || raw.isEmpty) return [];
    final decoded = jsonDecode(raw) as List<dynamic>;
    return decoded
        .whereType<Map<String, dynamic>>()
        .map(CollectionItem.fromJson)
        .toList();
  }

  Future<void> saveCollectionItems(List<CollectionItem> items) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _collectionItemsKey,
      jsonEncode(items.map((i) => i.toJson()).toList()),
    );
  }

  // ---- AI Config ----
  Future<String> loadApiKey() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_apiKeyKey)?.trim() ?? '';
  }

  Future<void> saveApiKey(String key) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_apiKeyKey, key.trim());
  }

  Future<String> loadModel() async {
    final prefs = await SharedPreferences.getInstance();
    final value = prefs.getString(_modelKey)?.trim();
    return (value == null || value.isEmpty) ? defaultModel : value;
  }

  Future<void> saveModel(String model) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(
      _modelKey,
      model.trim().isEmpty ? defaultModel : model.trim(),
    );
  }

  // ---- Theme ----
  Future<ThemeMode> loadThemeMode() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_themeKey);
    switch (raw) {
      case 'light':
        return ThemeMode.light;
      case 'dark':
        return ThemeMode.dark;
      default:
        return ThemeMode.system;
    }
  }

  Future<void> saveThemeMode(ThemeMode mode) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_themeKey, mode.name);
  }

  // ---- User Name ----
  Future<String> loadUserName() async {
    final prefs = await SharedPreferences.getInstance();
    return prefs.getString(_userNameKey)?.trim() ?? '';
  }

  Future<void> saveUserName(String name) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userNameKey, name.trim());
  }

  // ---- Full JSON Backup Export / Import ----
  String exportAllJson({
    required List<TaskItem> tasks,
    required List<CollectionCategory> categories,
    required List<CollectionItem> collectionItems,
    required ThemeMode themeMode,
  }) {
    const encoder = JsonEncoder.withIndent('  ');
    return encoder.convert({
      'version': 3,
      'exportedAt': DateTime.now().toIso8601String(),
      'tasks': tasks.map((t) => t.toJson()).toList(),
      'collectionCategories': categories.map((c) => c.toJson()).toList(),
      'collections': collectionItems.map((i) => i.toJson()).toList(),
      'settings': {'theme': themeMode.name},
    });
  }

  ({
    List<TaskItem> tasks,
    List<CollectionCategory>? categories,
    List<CollectionItem>? collectionItems,
  }) parseImportJson(String rawText) {
    final decoded = jsonDecode(rawText);
    if (decoded is! Map<String, dynamic>) {
      throw Exception('Invalid backup JSON format.');
    }
    final rawTasks = decoded['tasks'];
    if (rawTasks is! List) {
      throw Exception('Invalid backup: missing tasks array.');
    }
    final tasks = rawTasks
        .whereType<Map<String, dynamic>>()
        .where((m) => m['id'] is String && m['title'] is String)
        .map(TaskItem.fromJson)
        .toList();

    List<CollectionCategory>? categories;
    List<CollectionItem>? items;
    final rawCats = decoded['collectionCategories'];
    final rawItems = decoded['collections'];
    if (rawCats is List && rawItems is List) {
      categories = rawCats
          .whereType<Map<String, dynamic>>()
          .where((m) => m['id'] is String && m['name'] is String)
          .map(CollectionCategory.fromJson)
          .toList();
      final validCatIds = categories.map((c) => c.id).toSet();
      final fallbackId = categories.isNotEmpty ? categories.first.id : null;
      items = rawItems
          .whereType<Map<String, dynamic>>()
          .where((m) => m['id'] is String && m['title'] is String)
          .map(CollectionItem.fromJson)
          .map((item) {
            if (validCatIds.contains(item.categoryId)) return item;
            if (fallbackId == null) return null;
            return item.copyWith(categoryId: fallbackId);
          })
          .whereType<CollectionItem>()
          .toList();
    }

    return (tasks: tasks, categories: categories, collectionItems: items);
  }
}

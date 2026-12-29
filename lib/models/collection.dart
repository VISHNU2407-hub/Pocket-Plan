import 'package:flutter/material.dart';

enum CollectionStatus { notStarted, inProgress, completed }

extension CollectionStatusExt on CollectionStatus {
  String get label {
    switch (this) {
      case CollectionStatus.notStarted:
        return 'Not Started';
      case CollectionStatus.inProgress:
        return 'In Progress';
      case CollectionStatus.completed:
        return 'Completed';
    }
  }

  String get key {
    switch (this) {
      case CollectionStatus.notStarted:
        return 'not_started';
      case CollectionStatus.inProgress:
        return 'in_progress';
      case CollectionStatus.completed:
        return 'completed';
    }
  }

  Color get color {
    switch (this) {
      case CollectionStatus.notStarted:
        return const Color(0xFF64748B);
      case CollectionStatus.inProgress:
        return const Color(0xFFD97706);
      case CollectionStatus.completed:
        return const Color(0xFF059669);
    }
  }

  static CollectionStatus fromKey(String? raw) {
    switch (raw) {
      case 'in_progress':
        return CollectionStatus.inProgress;
      case 'completed':
        return CollectionStatus.completed;
      default:
        return CollectionStatus.notStarted;
    }
  }
}

const defaultCollectionCategories = <String>[
  'Articles & Links',
  'YouTube Videos',
  'Instagram Reels',
  'Screenshots',
  'Notes',
  'Learning',
];

String normalizeHttpUrl(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return '';
  if (RegExp(r'^https?://', caseSensitive: false).hasMatch(trimmed)) {
    return trimmed;
  }
  return 'https://$trimmed';
}

bool isValidHttpUrl(String raw) {
  final trimmed = raw.trim();
  if (trimmed.isEmpty) return false;
  if (RegExp(r'^[a-zA-Z][a-zA-Z0-9+.-]*:').hasMatch(trimmed) &&
      !RegExp(r'^https?://', caseSensitive: false).hasMatch(trimmed)) {
    return false;
  }
  final uri = Uri.tryParse(normalizeHttpUrl(trimmed));
  if (uri == null) return false;
  if (uri.scheme != 'http' && uri.scheme != 'https') return false;
  final host = uri.host.toLowerCase();
  return host == 'localhost' || host.contains('.');
}

String? getSafeExternalUrl(String? raw) {
  if (raw == null || raw.trim().isEmpty) return null;
  final uri = Uri.tryParse(raw.trim());
  if (uri == null) return null;
  if (uri.scheme != 'http' && uri.scheme != 'https') return null;
  return uri.toString();
}

({String label, Color color})? getUrlPlatform(String? raw) {
  final safe = getSafeExternalUrl(raw);
  if (safe == null) return null;
  final host = Uri.parse(safe).host.toLowerCase().replaceFirst(RegExp(r'^www\.'), '');
  if (host.contains('youtube.com') || host.contains('youtu.be')) {
    return (label: 'YouTube', color: const Color(0xFFE11D48));
  }
  if (host.contains('instagram.com')) {
    return (label: 'Instagram', color: const Color(0xFFC026D3));
  }
  if (host.contains('github.com')) {
    return (label: 'GitHub', color: const Color(0xFF334155));
  }
  return (label: host, color: const Color(0xFF475569));
}

class CollectionCategory {
  final String id;
  final String name;
  final DateTime createdAt;

  const CollectionCategory({
    required this.id,
    required this.name,
    required this.createdAt,
  });

  CollectionCategory copyWith({String? name}) => CollectionCategory(
        id: id,
        name: name ?? this.name,
        createdAt: createdAt,
      );

  Map<String, dynamic> toJson() => {
        'id': id,
        'name': name,
        'createdAt': createdAt.toIso8601String(),
      };

  factory CollectionCategory.fromJson(Map<String, dynamic> json) {
    return CollectionCategory(
      id: json['id'] as String,
      name: json['name'] as String,
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

class CollectionItem {
  final String id;
  final String title;
  final String? url;
  final String? description;
  final String? imageBase64; // persistent base64 JPEG stored locally
  final String categoryId;
  final List<String> tags;
  final CollectionStatus status;
  final DateTime createdAt;
  final DateTime updatedAt;

  const CollectionItem({
    required this.id,
    required this.title,
    this.url,
    this.description,
    this.imageBase64,
    required this.categoryId,
    this.tags = const [],
    this.status = CollectionStatus.notStarted,
    required this.createdAt,
    required this.updatedAt,
  });

  CollectionItem copyWith({
    String? title,
    String? url,
    bool clearUrl = false,
    String? description,
    bool clearDescription = false,
    String? imageBase64,
    bool clearImage = false,
    String? categoryId,
    List<String>? tags,
    CollectionStatus? status,
    DateTime? updatedAt,
  }) {
    return CollectionItem(
      id: id,
      title: title ?? this.title,
      url: clearUrl ? null : (url ?? this.url),
      description: clearDescription ? null : (description ?? this.description),
      imageBase64: clearImage ? null : (imageBase64 ?? this.imageBase64),
      categoryId: categoryId ?? this.categoryId,
      tags: tags ?? this.tags,
      status: status ?? this.status,
      createdAt: createdAt,
      updatedAt: updatedAt ?? DateTime.now(),
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'title': title,
        'url': url,
        'description': description,
        'imageBase64': imageBase64,
        'categoryId': categoryId,
        'tags': tags,
        'status': status.key,
        'createdAt': createdAt.toIso8601String(),
        'updatedAt': updatedAt.toIso8601String(),
      };

  factory CollectionItem.fromJson(Map<String, dynamic> json) {
    final rawTags = json['tags'];
    final tags = rawTags is List
        ? rawTags.whereType<String>().map((t) => t.trim()).where((t) => t.isNotEmpty).toList()
        : <String>[];
    final rawUrl = json['url'] as String?;
    return CollectionItem(
      id: json['id'] as String,
      title: json['title'] as String,
      url: rawUrl != null ? getSafeExternalUrl(rawUrl) : null,
      description: json['description'] as String?,
      imageBase64: json['imageBase64'] as String?,
      categoryId: json['categoryId'] as String,
      tags: tags,
      status: CollectionStatusExt.fromKey(json['status'] as String?),
      createdAt: DateTime.tryParse(json['createdAt'] as String? ?? '') ??
          DateTime.now(),
      updatedAt: DateTime.tryParse(json['updatedAt'] as String? ?? '') ??
          DateTime.now(),
    );
  }
}

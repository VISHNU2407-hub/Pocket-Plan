import 'dart:convert';
import 'dart:typed_data';
import 'package:http/http.dart' as http;
import '../models/task.dart';

class GroqExtractionResult {
  final String contextSummary;
  final List<ReviewGroup> groups;

  const GroqExtractionResult({
    required this.contextSummary,
    required this.groups,
  });
}

class GroqService {
  static const _chatEndpoint = 'https://api.groq.com/openai/v1/chat/completions';
  static const _modelsEndpoint = 'https://api.groq.com/openai/v1/models';

  Future<({bool ok, String message})> testConnection({
    required String apiKey,
    required String model,
  }) async {
    if (apiKey.trim().isEmpty) {
      return (ok: false, message: 'Enter your Groq API key first.');
    }
    try {
      final res = await http
          .get(
            Uri.parse(_modelsEndpoint),
            headers: {'Authorization': 'Bearer ${apiKey.trim()}'},
          )
          .timeout(const Duration(seconds: 15));

      if (res.statusCode == 401) {
        return (ok: false, message: 'Invalid or expired Groq API key.');
      }
      if (res.statusCode != 200) {
        return (ok: false, message: 'Groq returned HTTP ${res.statusCode}.');
      }
      final body = jsonDecode(res.body) as Map<String, dynamic>;
      final models = (body['data'] as List<dynamic>? ?? [])
          .map((m) => (m as Map<String, dynamic>)['id'] as String?)
          .whereType<String>()
          .toSet();
      final available = models.isEmpty || models.contains(model);
      return (
        ok: true,
        message: available
            ? 'Connected to Groq. Model $model is ready.'
            : 'Connected to Groq, but $model was not listed.',
      );
    } catch (e) {
      return (ok: false, message: 'Connection failed: $e');
    }
  }

  Future<GroqExtractionResult> extractTasks({
    required String apiKey,
    required String model,
    List<Uint8List> imageBytesList = const [],
    String? textInput,
    String? userHint,
  }) async {
    if (apiKey.trim().isEmpty) {
      throw Exception('GROQ_API_KEY is not configured. Add it in Settings first.');
    }
    final cleanedText = textInput?.trim() ?? '';
    final cleanedHint = userHint?.trim() ?? '';
    if (imageBytesList.isEmpty && cleanedText.isEmpty) {
      throw Exception('Add at least one image or paste some text to extract tasks.');
    }
    final today = todayDateString();

    final systemPrompt = [
      'You are a precise task-extraction assistant.',
      'Analyze the provided image(s) and/or text description for their actual context and extract every distinct actionable task.',
      'Set `scope` accurately for each task:',
      '- "daily": ONLY for repeating daily habits/routines (e.g. Daily workout, Read 20 pages, Solve 2 DSA problems).',
      '- "today": ONLY for one-off items clearly meant for today.',
      '- "list": for separate project collections, roadmaps, Priority Matrix items, assignments, or multi-item lists (default when unsure).',
      'Group related items under a clear, short `group` heading matching the content structure:',
      '- e.g. 7 ML projects -> group: "ML Projects".',
      '- e.g. Priority Matrix -> "Urgent & Important", "Not Urgent & Important", "Urgent & Unimportant", "Not Urgent & Unimportant".',
      '- NEVER invent missing due dates, times, or details; use null when absent.',
      '- Date format YYYY-MM-DD or null.',
      '- Priority values: none, low, medium, high.',
      'Today is $today.',
    ].join('\n');

    final promptBuffer = StringBuffer();
    if (imageBytesList.isNotEmpty && cleanedText.isNotEmpty) {
      promptBuffer.writeln(
        'Extract all grouped actionable tasks from the image(s) and the description below.',
      );
      promptBuffer.writeln();
      promptBuffer.writeln('Description:');
      promptBuffer.writeln(cleanedText);
    } else if (cleanedText.isNotEmpty) {
      promptBuffer.writeln(
        'Extract all grouped actionable tasks from the text/description below.',
      );
      promptBuffer.writeln();
      promptBuffer.writeln(cleanedText);
    } else {
      promptBuffer.writeln('Extract all grouped actionable tasks from the image(s).');
    }
    if (cleanedHint.isNotEmpty) {
      promptBuffer.writeln();
      promptBuffer.write('Note: $cleanedHint');
    }

    final Object userContent = imageBytesList.isEmpty
        ? promptBuffer.toString()
        : <Map<String, dynamic>>[
            {'type': 'text', 'text': promptBuffer.toString()},
            for (final bytes in imageBytesList)
              {
                'type': 'image_url',
                'image_url': {
                  'url': 'data:image/jpeg;base64,${base64Encode(bytes)}',
                },
              },
          ];

    final schema = {
      'name': 'task_extraction',
      'strict': true,
      'schema': {
        'type': 'object',
        'properties': {
          'context_summary': {'type': 'string'},
          'tasks': {
            'type': 'array',
            'items': {
              'type': 'object',
              'properties': {
                'title': {'type': 'string'},
                'group': {'type': 'string'},
                'category': {'type': 'string'},
                'scope': {
                  'type': 'string',
                  'enum': ['daily', 'today', 'list'],
                },
                'priority': {
                  'type': 'string',
                  'enum': ['none', 'low', 'medium', 'high'],
                },
                'due_date': {
                  'type': ['string', 'null'],
                },
                'description': {
                  'type': ['string', 'null'],
                },
              },
              'required': [
                'title',
                'group',
                'category',
                'scope',
                'priority',
                'due_date',
                'description',
              ],
              'additionalProperties': false,
            },
          },
        },
        'required': ['context_summary', 'tasks'],
        'additionalProperties': false,
      },
    };

    final res = await http
        .post(
          Uri.parse(_chatEndpoint),
          headers: {
            'Authorization': 'Bearer ${apiKey.trim()}',
            'Content-Type': 'application/json',
          },
          body: jsonEncode({
            'model': model,
            'temperature': 0.1,
            'max_completion_tokens': 4096,
            'messages': [
              {'role': 'system', 'content': systemPrompt},
              {'role': 'user', 'content': userContent},
            ],
            'response_format': {'type': 'json_schema', 'json_schema': schema},
          }),
        )
        .timeout(const Duration(seconds: 45));

    if (res.statusCode == 401) {
      throw Exception('Invalid GROQ_API_KEY. Please check Settings.');
    }
    if (res.statusCode == 413) {
      throw Exception('Image payload is too large. Try fewer or smaller images.');
    }
    if (res.statusCode == 429) {
      throw Exception('Groq rate limit reached. Wait a moment and try again.');
    }
    if (res.statusCode != 200) {
      throw Exception('Groq API error (HTTP ${res.statusCode}).');
    }

    late final Map<String, dynamic> body;
    late final Map<String, dynamic> parsed;
    try {
      body = jsonDecode(res.body) as Map<String, dynamic>;
      final choices = body['choices'] as List<dynamic>? ?? [];
      final content = (choices.first as Map<String, dynamic>)['message']
          ['content'] as String;
      parsed = jsonDecode(content) as Map<String, dynamic>;
    } catch (_) {
      throw Exception('AI returned malformed JSON. Please try again.');
    }

    final rawTasks = parsed['tasks'] as List<dynamic>? ?? [];
    final groupMap = <String, ReviewGroup>{};
    var counter = 0;

    for (final entry in rawTasks) {
      final m = entry as Map<String, dynamic>;
      final title = (m['title'] as String? ?? '').trim();
      if (title.isEmpty) continue;
      counter++;

      final groupName = (m['group'] as String? ?? 'General').trim();
      final resolvedGroup = groupName.isEmpty ? 'General' : groupName;
      final priorityStr = (m['priority'] as String? ?? 'none').toLowerCase();
      final priority = TaskPriority.values.firstWhere(
        (p) => p.name == priorityStr,
        orElse: () => TaskPriority.none,
      );
      final scopeStr = (m['scope'] as String? ?? 'list').toLowerCase();
      final scope = TaskScope.values.firstWhere(
        (s) => s.name == scopeStr,
        orElse: () => TaskScope.list,
      );

      final group = groupMap.putIfAbsent(
        resolvedGroup,
        () => ReviewGroup(
          groupId: 'grp_${DateTime.now().microsecondsSinceEpoch}_$counter',
          name: resolvedGroup,
          items: [],
        ),
      );

      group.items.add(
        ReviewItem(
          id: 'item_${DateTime.now().microsecondsSinceEpoch}_$counter',
          title: title,
          category: (m['category'] as String? ?? 'General').trim(),
          priority: priority,
          scope: scope,
          dueDate: m['due_date'] as String?,
          notes: m['description'] as String?,
        ),
      );
    }

    return GroqExtractionResult(
      contextSummary: parsed['context_summary'] as String? ?? 'Extracted tasks',
      groups: groupMap.values.toList(),
    );
  }
}

import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:receive_sharing_intent/receive_sharing_intent.dart';

class SharedPayload {
  final String? textOrUrl;
  final List<String> imagePaths;

  const SharedPayload({
    this.textOrUrl,
    this.imagePaths = const [],
  });

  bool get hasImages => imagePaths.isNotEmpty;
  bool get hasText => textOrUrl != null && textOrUrl!.trim().isNotEmpty;
}

/// Listens for incoming Android Share Sheet intents (URLs, text, images from
/// Instagram, YouTube, Chrome, Gallery, etc.).
class ShareService {
  StreamSubscription<List<SharedMediaFile>>? _sub;

  void startListening(void Function(SharedPayload payload) onShared) {
    try {
      // When app is already open / in background
      _sub = ReceiveSharingIntent.instance.getMediaStream().listen(
        (files) {
          final payload = _parseFiles(files);
          if (payload != null) onShared(payload);
        },
        onError: (Object err) => debugPrint('Share stream error: $err'),
      );

      // When app was cold-started via Share Sheet
      ReceiveSharingIntent.instance.getInitialMedia().then((files) {
        final payload = _parseFiles(files);
        if (payload != null) {
          onShared(payload);
          ReceiveSharingIntent.instance.reset();
        }
      });
    } catch (e) {
      debugPrint('ShareService skipped on this platform: $e');
    }
  }

  SharedPayload? _parseFiles(List<SharedMediaFile> files) {
    if (files.isEmpty) return null;
    final imagePaths = <String>[];
    String? textOrUrl;

    for (final f in files) {
      if (f.type == SharedMediaType.image) {
        imagePaths.add(f.path);
      } else if (f.type == SharedMediaType.text || f.type == SharedMediaType.url) {
        textOrUrl ??= f.path;
      }
    }

    if (imagePaths.isEmpty && (textOrUrl == null || textOrUrl.trim().isEmpty)) {
      return null;
    }
    return SharedPayload(textOrUrl: textOrUrl, imagePaths: imagePaths);
  }

  void dispose() {
    _sub?.cancel();
  }
}

import 'package:flutter/foundation.dart';

class AppConfig {
  static String get apiBaseUrl {
    const envUrl = String.fromEnvironment('API_URL', defaultValue: '');
    if (envUrl.isNotEmpty) return envUrl;
    if (!kIsWeb && defaultTargetPlatform == TargetPlatform.android) {
      return 'http://10.0.2.2:8080/api';
    }
    return 'http://localhost:8080/api';
  }

  static const String googleServerClientId = String.fromEnvironment('GOOGLE_CLIENT_ID', defaultValue: '');
  static const bool enableDemoMode = bool.fromEnvironment('ENABLE_DEMO', defaultValue: true);
}

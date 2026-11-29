class AppConstants {
  static const String demoPhone = '9999999999';

  static const List<Map<String, String>> languages = [
    {'code': 'en', 'badge': 'A', 'native': 'English', 'english': 'English', 'speech': 'en-IN'},
    {'code': 'hi', 'badge': 'अ', 'native': 'हिन्दी', 'english': 'Hindi', 'speech': 'hi-IN'},
    {'code': 'te', 'badge': 'తె', 'native': 'తెలుగు', 'english': 'Telugu', 'speech': 'te-IN'},
    {'code': 'ta', 'badge': 'த', 'native': 'தமிழ்', 'english': 'Tamil', 'speech': 'ta-IN'},
    {'code': 'kn', 'badge': 'ಕ', 'native': 'ಕನ್ನಡ', 'english': 'Kannada', 'speech': 'kn-IN'},
    {'code': 'mr', 'badge': 'म', 'native': 'मराठी', 'english': 'Marathi', 'speech': 'mr-IN'},
    {'code': 'bn', 'badge': 'ব', 'native': 'বাংলা', 'english': 'Bengali', 'speech': 'bn-IN'},
    {'code': 'gu', 'badge': 'ગ', 'native': 'ગુજરાતી', 'english': 'Gujarati', 'speech': 'gu-IN'},
    {'code': 'ml', 'badge': 'മ', 'native': 'മലയാളം', 'english': 'Malayalam', 'speech': 'ml-IN'},
  ];

  static String languageNative(String code) {
    return languages.firstWhere((l) => l['code'] == code, orElse: () => languages.first)['native']!;
  }

  static String languageEnglish(String code) {
    return languages.firstWhere((l) => l['code'] == code, orElse: () => languages.first)['english']!;
  }

  static const List<String> paymentMethods = ['cash', 'upi', 'bank_transfer', 'other'];
}

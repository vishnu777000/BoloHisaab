import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/constants.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';

class LanguageScreen extends ConsumerWidget {
  final bool fromSettings;
  const LanguageScreen({super.key, this.fromSettings = false});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final currentLang = ref.watch(appSyncProvider).language;
    final isAuth = ref.watch(authProvider).isAuthenticated;

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: fromSettings ? AppBar(title: const Text('Language')) : null,
      body: SafeArea(
        child: Column(
          children: [
            const SizedBox(height: 16),
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 24),
              child: Column(
                children: [
                  Text('Choose Your Language', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
                  SizedBox(height: 4),
                  Text('Select from 9 Indian languages', style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                ],
              ),
            ),
            const SizedBox(height: 16),
            Expanded(
              child: ListView.builder(
                padding: const EdgeInsets.symmetric(horizontal: 24),
                itemCount: AppConstants.languages.length,
                itemBuilder: (_, i) {
                  final lang = AppConstants.languages[i];
                  final selected = currentLang == lang['code'];
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InkWell(
                      onTap: () => ref.read(appSyncProvider.notifier).setLanguage(lang['code']!),
                      borderRadius: BorderRadius.circular(12),
                      child: Container(
                        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        decoration: BoxDecoration(
                          color: selected ? AppColors.primaryLight.withValues(alpha: 0.6) : Colors.white,
                          borderRadius: BorderRadius.circular(12),
                          border: Border.all(color: selected ? AppColors.primary : AppColors.border, width: selected ? 2 : 1),
                        ),
                        child: Row(
                          children: [
                            CircleAvatar(
                              radius: 20,
                              backgroundColor: selected ? AppColors.primary : AppColors.primaryLight,
                              child: Text(lang['badge']!, style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700, color: selected ? Colors.white : AppColors.primaryDark)),
                            ),
                            const SizedBox(width: 14),
                            Expanded(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(lang['native']!, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w700)),
                                  Text(lang['english']!, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                ],
                              ),
                            ),
                            Icon(selected ? Icons.check_circle : Icons.radio_button_unchecked, color: selected ? AppColors.primary : AppColors.textMuted),
                          ],
                        ),
                      ),
                    ),
                  );
                },
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(24),
              child: ElevatedButton(
                onPressed: () async {
                  if (isAuth) {
                    try {
                      await DioClient.instance.put('/users/language', data: {'preferred_language': currentLang});
                    } catch (_) {}
                    if (context.mounted) context.pop();
                  } else {
                    context.push('/login');
                  }
                },
                child: const Text('Continue'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

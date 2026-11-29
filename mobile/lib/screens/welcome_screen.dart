import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../app/config/app_config.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';

class WelcomeScreen extends ConsumerStatefulWidget {
  const WelcomeScreen({super.key});

  @override
  ConsumerState<WelcomeScreen> createState() => _WelcomeScreenState();
}

class _WelcomeScreenState extends ConsumerState<WelcomeScreen> {
  bool _demoLoading = false;

  Future<void> _handleDemo() async {
    setState(() => _demoLoading = true);
    try {
      await ref.read(authProvider.notifier).demoLogin();
      if (mounted) context.go('/home');
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _demoLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              const SizedBox(height: 12),
              Image.asset('assets/images/logo.png', width: 165),
              const SizedBox(height: 24),
              const Text(
                'Keep track of your work, wages and payments with your voice.',
                textAlign: TextAlign.center,
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.textPrimary, height: 1.3),
              ),
              const SizedBox(height: 24),
              _featureTile(Icons.mic_none_rounded, "Speak, don't type — record work in your language"),
              const SizedBox(height: 12),
              _featureTile(Icons.calculate_outlined, 'Auto wage & pending balance calculation'),
              const SizedBox(height: 12),
              _featureTile(Icons.trending_up_rounded, 'See your daily, weekly & monthly earnings'),
              const Spacer(),
              ElevatedButton(
                onPressed: () => context.push('/language'),
                child: const Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text('Get Started'),
                    Icon(Icons.arrow_forward_rounded),
                  ],
                ),
              ),
              if (AppConfig.enableDemoMode) ...[
                const SizedBox(height: 10),
                OutlinedButton.icon(
                  onPressed: _demoLoading ? null : _handleDemo,
                  style: OutlinedButton.styleFrom(
                    minimumSize: const Size(double.infinity, 48),
                    side: const BorderSide(color: AppColors.primary),
                    foregroundColor: AppColors.primaryDark,
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12)),
                  ),
                  icon: _demoLoading
                      ? const SizedBox(width: 18, height: 18, child: CircularProgressIndicator(strokeWidth: 2))
                      : const Icon(Icons.auto_awesome),
                  label: const Text('Try Demo Mode', style: TextStyle(fontWeight: FontWeight.w700)),
                ),
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _featureTile(IconData icon, String text) {
    return Container(
      padding: const EdgeInsets.all(12),
      decoration: BoxDecoration(
        color: AppColors.background,
        borderRadius: BorderRadius.circular(12),
        border: Border.all(color: const Color(0xFFEEEEEE)),
      ),
      child: Row(
        children: [
          CircleAvatar(radius: 20, backgroundColor: AppColors.primaryLight, child: Icon(icon, color: AppColors.primaryDark)),
          const SizedBox(width: 14),
          Expanded(child: Text(text, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w500))),
        ],
      ),
    );
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';

class OnboardingScreen extends ConsumerStatefulWidget {
  const OnboardingScreen({super.key});

  @override
  ConsumerState<OnboardingScreen> createState() => _OnboardingScreenState();
}

class _OnboardingScreenState extends ConsumerState<OnboardingScreen> {
  final _workTypeCtrl = TextEditingController(text: 'Construction');
  final _locationCtrl = TextEditingController();
  final _wageCtrl = TextEditingController(text: '600');
  bool _loading = false;

  @override
  void dispose() {
    _workTypeCtrl.dispose();
    _locationCtrl.dispose();
    _wageCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _loading = true);
    try {
      await ref.read(authProvider.notifier).updateProfile({
        'work_type': _workTypeCtrl.text.trim(),
        'location': _locationCtrl.text.trim(),
        'default_daily_wage': int.tryParse(_wageCtrl.text) ?? 600,
      });
      if (mounted) context.go('/role');
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _loading = false);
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
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const SizedBox(height: 16),
              const Text('Work Details', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              const Text('Help us personalize your wage ledger (optional)', style: TextStyle(color: AppColors.textSecondary)),
              const SizedBox(height: 24),
              TextField(controller: _workTypeCtrl, decoration: const InputDecoration(labelText: 'Type of Work', prefixIcon: Icon(Icons.work_outline))),
              const SizedBox(height: 14),
              TextField(controller: _locationCtrl, decoration: const InputDecoration(labelText: 'Location / City', prefixIcon: Icon(Icons.location_on_outlined))),
              const SizedBox(height: 14),
              TextField(controller: _wageCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Default Daily Wage (₹)', prefixIcon: Icon(Icons.currency_rupee))),
              const Spacer(),
              ElevatedButton(
                onPressed: _loading ? null : _save,
                child: _loading
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                    : const Text('Save & Continue'),
              ),
              const SizedBox(height: 8),
              TextButton(onPressed: () => context.go('/home'), child: const Center(child: Text('Skip for now'))),
            ],
          ),
        ),
      ),
    );
  }
}

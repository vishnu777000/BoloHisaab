import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/constants.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';

class ProfileScreen extends ConsumerStatefulWidget {
  const ProfileScreen({super.key});

  @override
  ConsumerState<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends ConsumerState<ProfileScreen> {
  bool _resetting = false;

  Future<void> _resetDemo() async {
    setState(() => _resetting = true);
    try {
      await DioClient.instance.post('/demo/reset');
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Demo data reset to defaults!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger));
    } finally {
      if (mounted) setState(() => _resetting = false);
    }
  }

  Future<void> _logout() async {
    await ref.read(authProvider.notifier).logout();
    if (mounted) context.go('/login');
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final sync = ref.watch(appSyncProvider);
    final user = auth.user;
    final name = user?['name']?.toString() ?? 'Worker';
    final isDemo = user?['phone'] == AppConstants.demoPhone;
    final langLabel = AppConstants.languageNative(sync.language);

    return Scaffold(
      appBar: AppBar(title: Text(Translations.get(sync.language, 'profileSettings'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          AppCard(
            child: Row(
              children: [
                CircleAvatar(
                  radius: 28,
                  backgroundColor: AppColors.primaryLight,
                  child: Text(name.isNotEmpty ? name[0].toUpperCase() : 'W', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(name, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                      Text(
                        '${user?['work_type'] ?? 'Labour Worker'}${user?['location'] != null && user!['location'].toString().isNotEmpty ? ' • ${user['location']}' : ''}',
                        style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          AppCard(
            padding: EdgeInsets.zero,
            child: Column(
              children: [
                _menuItem(Icons.person_outline, Translations.get(sync.language, 'myProfile'), user?['phone']?.toString() ?? '', () => context.push('/profile/edit')),
                const Divider(height: 1),
                _menuItem(Icons.qr_code_2, 'Digital Worker ID & Statement', 'Shareable profile & CSV export', () => context.push('/worker-card')),
                const Divider(height: 1),
                _menuItem(Icons.badge_outlined, 'Role', (user?['role'] ?? 'worker').toString().toUpperCase(), () => context.push('/role?profile=1')),
                const Divider(height: 1),
                _menuItem(Icons.fact_check_outlined, 'My Attendance', 'Project attendance records', () => context.push('/attendance')),
                const Divider(height: 1),
                _menuItem(Icons.receipt_long_outlined, 'Personal Expenses', 'Separate from wage ledger', () => context.push('/expenses')),
                const Divider(height: 1),
                _menuItem(Icons.work_outline, 'Job Marketplace', 'Find & apply for site work', () => context.push('/jobs')),
                const Divider(height: 1),
                _menuItem(Icons.auto_awesome_outlined, 'AI Wage Insights & Docs', 'Ask assistant, forecast & receipt scan', () => context.push('/ai-insights')),
                const Divider(height: 1),
                _menuItem(Icons.task_alt_outlined, 'Work Tasks', 'Assigned site tasks', () => context.push('/tasks')),
                const Divider(height: 1),
                _menuItem(Icons.health_and_safety_outlined, 'Safety & Emergency SOS', 'Report hazards or SOS', () => context.push('/safety')),
                const Divider(height: 1),
                _menuItem(Icons.language, Translations.get(sync.language, 'language'), langLabel, () => context.push('/language?settings=1')),
                const Divider(height: 1),
                _menuItem(Icons.account_balance_wallet_outlined, Translations.get(sync.language, 'paymentsAdvances'), 'History & requests', () => context.push('/payments')),
                const Divider(height: 1),
                _menuItem(Icons.verified_outlined, Translations.get(sync.language, 'employerAck'), 'Confirmations & disputes', () => context.push('/acknowledgements')),
                const Divider(height: 1),
                _menuItem(Icons.gavel_outlined, 'Wage Dispute Centre', 'Report & track wage discrepancies', () => context.push('/disputes')),
                const Divider(height: 1),
                _menuItem(Icons.settings_outlined, Translations.get(sync.language, 'voiceSyncHelp'), 'Settings', () => context.push('/settings')),
              ],
            ),
          ),
          const SizedBox(height: 16),
          if (isDemo) ...[
            OutlinedButton.icon(
              onPressed: _resetting ? null : _resetDemo,
              style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48), foregroundColor: AppColors.primaryDark, side: const BorderSide(color: AppColors.primary)),
              icon: const Icon(Icons.refresh),
              label: Text(_resetting ? '...' : Translations.get(sync.language, 'resetDemo')),
            ),
            const SizedBox(height: 10),
          ],
          OutlinedButton.icon(
            onPressed: _logout,
            style: OutlinedButton.styleFrom(
              minimumSize: const Size(double.infinity, 48),
              foregroundColor: AppColors.danger,
              side: const BorderSide(color: Color(0xFFFFCDD2)),
              backgroundColor: AppColors.dangerLight,
            ),
            icon: const Icon(Icons.logout),
            label: Text(Translations.get(sync.language, 'signOut'), style: const TextStyle(fontWeight: FontWeight.w700)),
          ),
        ],
      ),
    );
  }

  Widget _menuItem(IconData icon, String title, String subtitle, VoidCallback onTap) {
    return ListTile(
      leading: Icon(icon, color: AppColors.textSecondary),
      title: Text(title, style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 15)),
      subtitle: subtitle.isNotEmpty ? Text(subtitle, style: const TextStyle(fontSize: 12, color: AppColors.textMuted)) : null,
      trailing: const Icon(Icons.chevron_right, color: AppColors.textMuted),
      onTap: onTap,
    );
  }
}

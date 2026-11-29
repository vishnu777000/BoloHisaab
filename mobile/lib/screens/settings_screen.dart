import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class SettingsScreen extends ConsumerStatefulWidget {
  const SettingsScreen({super.key});

  @override
  ConsumerState<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends ConsumerState<SettingsScreen> {
  bool _ttsEnabled = true;
  bool _dailyReminder = true;

  @override
  Widget build(BuildContext context) {
    final sync = ref.watch(appSyncProvider);

    return Scaffold(
      appBar: AppBar(title: const Text('Settings & Help')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Voice & Notifications', style: TextStyle(fontWeight: FontWeight.w800)),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Spoken Voice Summaries'),
                  subtitle: const Text('Read confirmations aloud'),
                  value: _ttsEnabled,
                  activeThumbColor: AppColors.primary,
                  onChanged: (v) => setState(() => _ttsEnabled = v),
                ),
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: const Text('Daily Work Reminder'),
                  subtitle: const Text('Evening reminder to log work'),
                  value: _dailyReminder,
                  activeThumbColor: AppColors.primary,
                  onChanged: (v) => setState(() => _dailyReminder = v),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Offline SQLite Sync', style: TextStyle(fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                Text('Status: ${sync.isOnline ? 'Online' : 'Offline'} • Waiting to synchronize: ${sync.pendingCount}'),
                const SizedBox(height: 10),
                OutlinedButton(
                  onPressed: (sync.isOnline && sync.pendingCount > 0 && !sync.isSyncing)
                      ? () => ref.read(appSyncProvider.notifier).syncNow()
                      : null,
                  child: Text(sync.isSyncing ? 'Syncing...' : 'Sync Now'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          const AppCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('Example Voice Commands', style: TextStyle(fontWeight: FontWeight.w800)),
                SizedBox(height: 8),
                Text('• "I worked today from 8 AM to 5 PM. My daily wage is 600 rupees, and I received 400 rupees."'),
                Text('• "My contractor paid me 2,000 rupees"'),
                Text('• "I received an advance of 1,000 rupees"'),
                Text('• "How much money is pending?"'),
                Text('• "How many days did I work this month?"'),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

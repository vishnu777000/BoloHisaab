import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/notifications');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['notifications'] as List<dynamic>? ?? []) : [];
      if (!mounted) return;
      setState(() {
        _items = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markAllRead() async {
    await DioClient.instance.put('/notifications/read-all');
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Notifications'),
        actions: [
          if (_items.any((n) => n['is_read'] == false || n['is_read'] == 0))
            TextButton(onPressed: _markAllRead, child: const Text('Read All')),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: EmptyStateView(icon: Icons.notifications_none, title: 'All caught up!', subtitle: 'No new reminders or notifications.'),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _items.length,
                  itemBuilder: (_, i) {
                    final n = _items[i];
                    final unread = n['is_read'] == false || n['is_read'] == 0;
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        color: unread ? AppColors.primaryLight.withValues(alpha: 0.4) : Colors.white,
                        onTap: () async {
                          if (unread) {
                            await DioClient.instance.put('/notifications/${n['id']}/read');
                            _load();
                          }
                        },
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(n['title'].toString(), style: const TextStyle(fontWeight: FontWeight.w700)),
                                if (unread) const CircleAvatar(radius: 4, backgroundColor: AppColors.primary),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text(n['message'].toString(), style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                            const SizedBox(height: 4),
                            Text(Formatters.dateLong(n['created_at']?.toString()), style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                          ],
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}

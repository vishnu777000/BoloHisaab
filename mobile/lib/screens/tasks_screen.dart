import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';

class TasksScreen extends ConsumerStatefulWidget {
  const TasksScreen({super.key});

  @override
  ConsumerState<TasksScreen> createState() => _TasksScreenState();
}

class _TasksScreenState extends ConsumerState<TasksScreen> {
  List<Map<String, dynamic>> _tasks = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/tasks');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['tasks'] as List<dynamic>? ?? []) : [];
      if (mounted) {
        setState(() {
          _tasks = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _updateStatus(String id, String status) async {
    await DioClient.instance.put('/tasks/$id', data: {'status': status});
    _load();
  }

  Future<void> _createTaskDialog() async {
    final titleCtrl = TextEditingController();
    final descCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Site Task'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Task Title')),
            const SizedBox(height: 10),
            TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Description')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Create')),
        ],
      ),
    );
    if (ok == true && titleCtrl.text.trim().isNotEmpty) {
      await DioClient.instance.post('/tasks', data: {
        'title': titleCtrl.text.trim(),
        'description': descCtrl.text.trim(),
      });
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(authProvider).user?['role']?.toString() ?? 'worker';
    final canCreate = role == 'contractor' || role == 'supervisor' || role == 'admin';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Work Tasks'),
        actions: [if (canCreate) IconButton(onPressed: _createTaskDialog, icon: const Icon(Icons.add_task))],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _tasks.isEmpty
              ? EmptyStateView(
                  title: 'No tasks assigned',
                  subtitle: canCreate ? 'Create a task for your site team.' : 'Tasks assigned by your supervisor will appear here.',
                  actionLabel: canCreate ? 'Create Task' : null,
                  onAction: canCreate ? _createTaskDialog : null,
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _tasks.length,
                  itemBuilder: (_, i) {
                    final t = _tasks[i];
                    final status = t['status'].toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Expanded(child: Text(t['title'].toString(), style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800))),
                                StatusBadge(label: status.replaceAll('_', ' ').toUpperCase(), variant: status == 'done' ? 'paid' : 'pending'),
                              ],
                            ),
                            if ((t['description'] ?? '').toString().isNotEmpty) ...[
                              const SizedBox(height: 4),
                              Text(t['description'].toString(), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                            ],
                            const SizedBox(height: 10),
                            Wrap(
                              spacing: 8,
                              children: [
                                if (status != 'in_progress')
                                  ActionChip(label: const Text('Start'), onPressed: () => _updateStatus(t['id'].toString(), 'in_progress')),
                                if (status != 'done')
                                  ActionChip(label: const Text('Mark Done'), backgroundColor: AppColors.primaryLight, onPressed: () => _updateStatus(t['id'].toString(), 'done')),
                              ],
                            ),
                          ],
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}

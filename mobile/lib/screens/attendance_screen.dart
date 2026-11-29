import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';

class AttendanceScreen extends ConsumerStatefulWidget {
  final Map<String, dynamic>? project;
  const AttendanceScreen({super.key, this.project});

  @override
  ConsumerState<AttendanceScreen> createState() => _AttendanceScreenState();
}

class _AttendanceScreenState extends ConsumerState<AttendanceScreen> {
  List<Map<String, dynamic>> _members = [];
  List<Map<String, dynamic>> _workerHistory = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      if (widget.project != null) {
        final res = await DioClient.instance.get('/projects/${widget.project!['id']}/members');
        final raw = DioClient.unwrap(res);
        final list = raw is Map ? (raw['members'] as List<dynamic>? ?? []) : [];
        if (mounted) {
          setState(() {
            _members = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
            _loading = false;
          });
        }
      } else {
        final res = await DioClient.instance.get('/worker/attendance');
        final raw = DioClient.unwrap(res);
        final list = raw is Map ? (raw['attendance'] as List<dynamic>? ?? []) : [];
        if (mounted) {
          setState(() {
            _workerHistory = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
            _loading = false;
          });
        }
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _mark(Map<String, dynamic> member, String status) async {
    final baseWage = (member['daily_wage'] as num?)?.toInt() ?? 600;
    final wage = status == 'present' ? baseWage : status == 'half_day' ? (baseWage ~/ 2) : 0;
    try {
      await DioClient.instance.post('/attendance', data: {
        'project_id': widget.project!['id'],
        'worker_id': member['user_id'],
        'status': status,
        'wage_amount': wage,
      });
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text('${member['name']} marked $status (${Formatters.currency(wage)})')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(authProvider).user?['role']?.toString() ?? 'worker';
    final isMarking = widget.project != null && (role == 'contractor' || role == 'supervisor' || role == 'admin');

    return Scaffold(
      appBar: AppBar(title: Text(widget.project != null ? 'Attendance • ${widget.project!['name']}' : 'My Attendance')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : isMarking
              ? (_members.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: EmptyStateView(title: 'No workers in project', subtitle: 'Add workers to this project first.'),
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: _members.length,
                      itemBuilder: (_, i) {
                        final m = _members[i];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text('${m['name']} (${m['role_in_project']})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                                Text('${m['phone']} • Daily: ${Formatters.currency(m['daily_wage'] as num?)}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                const SizedBox(height: 10),
                                Wrap(
                                  spacing: 8,
                                  children: [
                                    ActionChip(label: const Text('Present'), backgroundColor: AppColors.primaryLight, onPressed: () => _mark(m, 'present')),
                                    ActionChip(label: const Text('Half Day'), backgroundColor: const Color(0xFFFFF8E1), onPressed: () => _mark(m, 'half_day')),
                                    ActionChip(label: const Text('Absent'), backgroundColor: AppColors.dangerLight, onPressed: () => _mark(m, 'absent')),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ))
              : (_workerHistory.isEmpty
                  ? const Padding(
                      padding: EdgeInsets.all(16),
                      child: EmptyStateView(title: 'No project attendance yet', subtitle: 'Attendance marked by your contractor or supervisor appears here.'),
                    )
                  : ListView.builder(
                      padding: const EdgeInsets.all(16),
                      itemCount: _workerHistory.length,
                      itemBuilder: (_, i) {
                        final a = _workerHistory[i];
                        return Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: AppCard(
                            child: Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(a['project_name'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                                    Text(Formatters.dateLong(a['attendance_date']?.toString()), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                  ],
                                ),
                                Column(
                                  crossAxisAlignment: CrossAxisAlignment.end,
                                  children: [
                                    StatusBadge(label: a['status'].toString(), variant: a['status'] == 'present' ? 'paid' : 'pending'),
                                    const SizedBox(height: 4),
                                    Text(Formatters.currency(a['wage_amount'] as num?), style: const TextStyle(fontWeight: FontWeight.w700)),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    )),
    );
  }
}

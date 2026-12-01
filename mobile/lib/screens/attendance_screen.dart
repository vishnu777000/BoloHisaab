import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api/dio_client.dart';
import '../core/database/local_db.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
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
  List<Map<String, dynamic>> _shiftLogs = [];
  Map<String, dynamic>? _activeShift;
  final _siteCtrl = TextEditingController();
  bool _loading = true;
  bool _submittingShift = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _siteCtrl.dispose();
    super.dispose();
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
        final results = await Future.wait([
          DioClient.instance.get('/worker/attendance'),
          DioClient.instance.get('/v1/attendance/history'),
        ]);
        final rawProj = DioClient.unwrap(results[0]);
        final projList = rawProj is Map ? (rawProj['attendance'] as List<dynamic>? ?? []) : [];
        final rawShift = DioClient.unwrap(results[1]);
        final shiftList = rawShift is Map ? (rawShift['logs'] as List<dynamic>? ?? []) : [];
        final active = rawShift is Map && rawShift['active_shift'] is Map
            ? Map<String, dynamic>.from(rawShift['active_shift'] as Map)
            : null;
        if (mounted) {
          setState(() {
            _workerHistory = projList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
            _shiftLogs = shiftList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
            _activeShift = active;
            _loading = false;
          });
        }
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _toggleShift() async {
    if (_submittingShift) return;
    setState(() => _submittingShift = true);
    final isCheckOut = _activeShift != null;
    final syncId = 'att_${DateTime.now().millisecondsSinceEpoch}';
    final payload = isCheckOut
        ? {
            'attendance_id': _activeShift!['id']?.toString() ?? '',
            'check_out_at': DateTime.now().toUtc().toIso8601String(),
          }
        : {
            'worksite_name': _siteCtrl.text.trim(),
            'check_in_at': DateTime.now().toUtc().toIso8601String(),
            'client_sync_id': syncId,
          };
    try {
      if (isCheckOut) {
        await DioClient.instance.post('/v1/attendance/check-out', data: payload);
      } else {
        await DioClient.instance.post('/v1/attendance/check-in', data: payload);
      }
      _siteCtrl.clear();
      await _load();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(isCheckOut ? 'Checked out! Shift hours recorded.' : 'Checked in for today.')),
        );
      }
    } catch (e) {
      await LocalDatabase.enqueueSync(isCheckOut ? 'CHECK_OUT' : 'CHECK_IN', syncId, payload);
      await ref.read(appSyncProvider.notifier).refreshPending();
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Offline: attendance queued and will sync automatically.')),
        );
      }
    } finally {
      if (mounted) setState(() => _submittingShift = false);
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
              : RefreshIndicator(
                  onRefresh: _load,
                  child: ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                const Text('Daily Shift Check-In / Out', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                                StatusBadge(
                                  label: _activeShift != null ? 'Checked In' : 'Off Shift',
                                  variant: _activeShift != null ? 'paid' : 'pending',
                                ),
                              ],
                            ),
                            const SizedBox(height: 8),
                            if (_activeShift == null) ...[
                              TextField(
                                controller: _siteCtrl,
                                decoration: const InputDecoration(
                                  labelText: 'Worksite / Contractor (optional)',
                                  prefixIcon: Icon(Icons.location_on_outlined),
                                ),
                              ),
                              const SizedBox(height: 10),
                            ] else
                              Padding(
                                padding: const EdgeInsets.only(bottom: 10),
                                child: Text(
                                  'Active site: ${(_activeShift!['worksite_name'] ?? '').toString().isEmpty ? 'General Site' : _activeShift!['worksite_name']}',
                                  style: const TextStyle(fontSize: 13, color: AppColors.textSecondary),
                                ),
                              ),
                            SizedBox(
                              width: double.infinity,
                              child: FilledButton.icon(
                                onPressed: _submittingShift ? null : _toggleShift,
                                icon: Icon(_activeShift != null ? Icons.logout : Icons.login),
                                label: Text(_submittingShift
                                    ? 'Saving...'
                                    : (_activeShift != null ? 'Check Out Now' : 'Check In Now')),
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 16),
                      if (_shiftLogs.isNotEmpty) ...[
                        const Text('My Shift Logs', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                        const SizedBox(height: 8),
                        ..._shiftLogs.map((s) {
                          final hrs = (s['working_hours'] as num?)?.toDouble() ?? 0;
                          final ot = (s['overtime_hours'] as num?)?.toDouble() ?? 0;
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: AppCard(
                              child: Row(
                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                children: [
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        (s['worksite_name'] ?? '').toString().isEmpty ? 'Daily Shift' : s['worksite_name'].toString(),
                                        style: const TextStyle(fontWeight: FontWeight.w800),
                                      ),
                                      Text(Formatters.dateLong(s['work_date']?.toString()), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                    ],
                                  ),
                                  Column(
                                    crossAxisAlignment: CrossAxisAlignment.end,
                                    children: [
                                      StatusBadge(
                                        label: s['status'] == 'checked_out' ? '${hrs.toStringAsFixed(1)}h' : 'Checked In',
                                        variant: s['status'] == 'checked_out' ? 'paid' : 'pending',
                                      ),
                                      if (ot > 0)
                                        Text('+${ot.toStringAsFixed(1)}h OT', style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: AppColors.primary)),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        }),
                        const SizedBox(height: 12),
                      ],
                      const Text('Project Attendance', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                      const SizedBox(height: 8),
                      if (_workerHistory.isEmpty)
                        const EmptyStateView(
                          title: 'No project attendance yet',
                          subtitle: 'Attendance marked by your contractor or supervisor appears here.',
                        )
                      else
                        ..._workerHistory.map((a) => Padding(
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
                            )),
                    ],
                  ),
                ),
    );
  }
}

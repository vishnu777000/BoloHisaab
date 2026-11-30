import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';
import '../widgets/location_picker_field.dart';

class JobsScreen extends ConsumerStatefulWidget {
  const JobsScreen({super.key});

  @override
  ConsumerState<JobsScreen> createState() => _JobsScreenState();
}

class _JobsScreenState extends ConsumerState<JobsScreen> {
  String _tab = 'all'; // all | applied
  List<Map<String, dynamic>> _jobs = [];
  List<Map<String, dynamic>> _apps = [];
  String _search = '';
  final TextEditingController _locFilterCtrl = TextEditingController();
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _locFilterCtrl.text = ref.read(authProvider).user?['location']?.toString() ?? '';
    _load();
  }

  @override
  void dispose() {
    _locFilterCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final qp = <String, dynamic>{};
      if (_search.isNotEmpty) qp['skill'] = _search;
      if (_locFilterCtrl.text.trim().isNotEmpty) qp['location'] = _locFilterCtrl.text.trim();
      final results = await Future.wait([
        DioClient.instance.get('/jobs', queryParameters: qp.isNotEmpty ? qp : null),
        DioClient.instance.get('/jobs/my-applications'),
      ]);
      final jRaw = DioClient.unwrap(results[0]);
      final aRaw = DioClient.unwrap(results[1]);
      final jList = jRaw is Map ? (jRaw['jobs'] as List<dynamic>? ?? []) : [];
      final aList = aRaw is Map ? (aRaw['applications'] as List<dynamic>? ?? []) : [];
      if (mounted) {
        setState(() {
          _jobs = jList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _apps = aList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _apply(String jobId) async {
    try {
      await DioClient.instance.post('/jobs/$jobId/apply', data: {});
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Applied successfully!')));
      _load();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger));
    }
  }

  Future<void> _postJobDialog() async {
    final titleCtrl = TextEditingController();
    final skillCtrl = TextEditingController();
    final locCtrl = TextEditingController();
    final wageCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Post a Job'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: titleCtrl, decoration: const InputDecoration(labelText: 'Job Title', hintText: 'e.g. Mason - Brick Work')),
            const SizedBox(height: 8),
            TextField(controller: skillCtrl, decoration: const InputDecoration(labelText: 'Skill Required', hintText: 'e.g. Mason, Electrician')),
            const SizedBox(height: 8),
            LocationPickerField(
              controller: locCtrl,
              label: 'Location / Area',
              defaultCity: ref.read(authProvider).user?['location']?.toString(),
            ),
            const SizedBox(height: 8),
            TextField(controller: wageCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Daily Wage (₹)', hintText: 'e.g. 700')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Post')),
        ],
      ),
    );
    if (ok == true && titleCtrl.text.trim().isNotEmpty) {
      await DioClient.instance.post('/jobs', data: {
        'title': titleCtrl.text.trim(),
        'skill_required': skillCtrl.text.trim(),
        'location': locCtrl.text.trim(),
        'daily_wage': int.tryParse(wageCtrl.text) ?? 700,
        'workers_needed': 5,
      });
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final role = ref.watch(authProvider).user?['role']?.toString() ?? 'worker';
    final isContractor = role == 'contractor' || role == 'admin';

    return Scaffold(
      appBar: AppBar(
        title: const Text('Job Marketplace'),
        actions: [
          if (isContractor)
            TextButton.icon(onPressed: _postJobDialog, icon: const Icon(Icons.add), label: const Text('Post Job')),
        ],
      ),
      body: Column(
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 10, 16, 8),
            child: Column(
              children: [
                Container(
                  padding: const EdgeInsets.all(4),
                  decoration: BoxDecoration(color: Colors.grey.shade200, borderRadius: BorderRadius.circular(24)),
                  child: Row(
                    children: [
                      _seg('All Jobs', 'all'),
                      _seg('Applied (${_apps.length})', 'applied'),
                    ],
                  ),
                ),
                const SizedBox(height: 10),
                TextField(
                  onChanged: (v) {
                    _search = v;
                    _load();
                  },
                  decoration: InputDecoration(
                    hintText: 'Filter by skill or title...',
                    prefixIcon: const Icon(Icons.search),
                    isDense: true,
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
                  ),
                ),
                const SizedBox(height: 8),
                LocationPickerField(
                  controller: _locFilterCtrl,
                  label: 'Filter by City / Area',
                  defaultCity: ref.read(authProvider).user?['location']?.toString(),
                  onChanged: (_) => _load(),
                ),
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator())
                : _tab == 'all'
                    ? (_jobs.isEmpty
                        ? EmptyStateView(
                            title: 'No open jobs yet',
                            subtitle: isContractor ? 'Post a job opening for workers.' : 'Check back soon for new site openings.',
                            actionLabel: isContractor ? 'Post Job' : null,
                            onAction: isContractor ? _postJobDialog : null,
                          )
                        : ListView.builder(
                            padding: const EdgeInsets.all(16),
                            itemCount: _jobs.length,
                            itemBuilder: (_, i) {
                              final j = _jobs[i];
                              final applied = j['has_applied'] == true;
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 12),
                                child: AppCard(
                                  child: Column(
                                    crossAxisAlignment: CrossAxisAlignment.start,
                                    children: [
                                      Text(j['title'].toString(), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                                      Text('${j['contractor_name']} • ${j['location']}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                      const SizedBox(height: 8),
                                      Row(
                                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                        children: [
                                          Text('${Formatters.currency(j['daily_wage'] as num?)} / day', style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                                          Text('${j['duration_text']} • ${j['workers_needed']} workers', style: const TextStyle(fontSize: 12, color: AppColors.textMuted)),
                                        ],
                                      ),
                                      const SizedBox(height: 10),
                                      ElevatedButton(
                                        onPressed: applied ? null : () => _apply(j['id'].toString()),
                                        child: Text(applied ? 'Applied ✓' : 'Apply Now'),
                                      ),
                                    ],
                                  ),
                                ),
                              );
                            },
                          ))
                    : (_apps.isEmpty
                        ? const Padding(padding: EdgeInsets.all(16), child: EmptyStateView(title: 'No applications yet', subtitle: 'Apply to open jobs in the All Jobs tab.'))
                        : ListView.builder(
                            padding: const EdgeInsets.all(16),
                            itemCount: _apps.length,
                            itemBuilder: (_, i) {
                              final a = _apps[i];
                              return Padding(
                                padding: const EdgeInsets.only(bottom: 10),
                                child: AppCard(
                                  child: Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Text(a['title'].toString(), style: const TextStyle(fontWeight: FontWeight.w800)),
                                          Text('${a['contractor_name']} • ${Formatters.currency(a['daily_wage'] as num?)}/day', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                        ],
                                      ),
                                      StatusBadge(label: a['status'].toString(), variant: 'paid'),
                                    ],
                                  ),
                                ),
                              );
                            },
                          )),
          ),
        ],
      ),
    );
  }

  Widget _seg(String label, String val) {
    final active = _tab == val;
    return Expanded(
      child: GestureDetector(
        onTap: () => setState(() => _tab = val),
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(color: active ? AppColors.primaryDark : Colors.transparent, borderRadius: BorderRadius.circular(20)),
          child: Text(label, textAlign: TextAlign.center, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: active ? Colors.white : AppColors.textSecondary)),
        ),
      ),
    );
  }
}

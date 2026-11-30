import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';
import '../widgets/location_picker_field.dart';

class ContractorDashboardScreen extends ConsumerStatefulWidget {
  const ContractorDashboardScreen({super.key});

  @override
  ConsumerState<ContractorDashboardScreen> createState() => _ContractorDashboardScreenState();
}

class _ContractorDashboardScreenState extends ConsumerState<ContractorDashboardScreen> {
  Map<String, dynamic>? _dash;
  List<Map<String, dynamic>> _projects = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final results = await Future.wait([
        DioClient.instance.get('/contractor/dashboard'),
        DioClient.instance.get('/projects'),
      ]);
      final d = Map<String, dynamic>.from(DioClient.unwrap(results[0]) as Map);
      final pRaw = DioClient.unwrap(results[1]);
      final pList = pRaw is Map ? (pRaw['projects'] as List<dynamic>? ?? []) : [];
      if (!mounted) return;
      setState(() {
        _dash = d;
        _projects = pList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (e) {
      if (mounted) {
        setState(() {
          _error = DioClient.extractError(e);
          _loading = false;
        });
      }
    }
  }

  Future<void> _createProjectDialog() async {
    final nameCtrl = TextEditingController();
    final locCtrl = TextEditingController();
    final budgetCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('New Project'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Project / Site Name')),
            const SizedBox(height: 10),
            LocationPickerField(
              controller: locCtrl,
              label: 'Site Location',
              defaultCity: ref.read(authProvider).user?['location']?.toString(),
            ),
            const SizedBox(height: 10),
            TextField(controller: budgetCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Budget (₹)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Create')),
        ],
      ),
    );
    if (ok == true && nameCtrl.text.trim().isNotEmpty) {
      await DioClient.instance.post('/projects', data: {
        'name': nameCtrl.text.trim(),
        'location': locCtrl.text.trim(),
        'budget': int.tryParse(budgetCtrl.text) ?? 0,
      });
      _load();
    }
  }

  Future<void> _addMemberDialog(String projectId) async {
    final phoneCtrl = TextEditingController();
    final wageCtrl = TextEditingController(text: '600');
    String roleInProj = 'worker';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Add Worker / Supervisor'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextField(controller: phoneCtrl, keyboardType: TextInputType.phone, decoration: const InputDecoration(labelText: 'Registered Phone Number')),
              const SizedBox(height: 10),
              TextField(controller: wageCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Daily Wage (₹)')),
              const SizedBox(height: 10),
              DropdownButtonFormField<String>(
                initialValue: roleInProj,
                items: const [
                  DropdownMenuItem(value: 'worker', child: Text('Worker')),
                  DropdownMenuItem(value: 'supervisor', child: Text('Supervisor')),
                ],
                onChanged: (v) => setS(() => roleInProj = v ?? 'worker'),
              ),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Add')),
          ],
        ),
      ),
    );
    if (ok == true && phoneCtrl.text.trim().isNotEmpty) {
      try {
        await DioClient.instance.post('/projects/$projectId/members', data: {
          'phone': phoneCtrl.text.trim(),
          'role_in_project': roleInProj,
          'daily_wage': int.tryParse(wageCtrl.text) ?? 600,
        });
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Member added!')));
        _load();
      } catch (e) {
        if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger));
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final user = ref.watch(authProvider).user;

    return Scaffold(
      appBar: AppBar(
        title: Text('Contractor • ${user?['name'] ?? ''}'),
        actions: [
          IconButton(onPressed: () => context.push('/jobs'), icon: const Icon(Icons.work_outline), tooltip: 'Job Marketplace'),
          IconButton(onPressed: _createProjectDialog, icon: const Icon(Icons.add_business_outlined), tooltip: 'New Project'),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: _loading
            ? const Center(child: CircularProgressIndicator())
            : _error != null
                ? Padding(padding: const EdgeInsets.all(16), child: ErrorView(message: _error!, onRetry: _load))
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [
                      GridView.count(
                        crossAxisCount: 2,
                        shrinkWrap: true,
                        physics: const NeverScrollableScrollPhysics(),
                        mainAxisSpacing: 12,
                        crossAxisSpacing: 12,
                        childAspectRatio: 1.5,
                        children: [
                          _tile('Total Workers', '${_dash?['total_workers'] ?? 0}', Icons.groups_outlined, AppColors.primaryDark),
                          _tile('Active Projects', '${_dash?['active_projects'] ?? 0}', Icons.apartment_outlined, AppColors.primaryDark),
                          _tile('Present Today', '${_dash?['today_present'] ?? 0}', Icons.check_circle_outline, AppColors.primaryDark),
                          _tile('Wage Liability', Formatters.currency(_dash?['total_liability'] as num?), Icons.currency_rupee, const Color(0xFFE65100)),
                        ],
                      ),
                      const SizedBox(height: 16),
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          const Text('Projects & Sites', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                          TextButton.icon(onPressed: _createProjectDialog, icon: const Icon(Icons.add, size: 18), label: const Text('New Project')),
                        ],
                      ),
                      const SizedBox(height: 8),
                      if (_projects.isEmpty)
                        EmptyStateView(
                          title: 'No projects yet',
                          subtitle: 'Create your first construction site or project to manage workers and attendance.',
                          actionLabel: 'Create Project',
                          onAction: _createProjectDialog,
                        )
                      else
                        ..._projects.map((p) {
                          return Padding(
                            padding: const EdgeInsets.only(bottom: 10),
                            child: AppCard(
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Row(
                                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                    children: [
                                      Expanded(child: Text(p['name'].toString(), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800))),
                                      StatusBadge(label: p['status'].toString(), variant: 'paid'),
                                    ],
                                  ),
                                  const SizedBox(height: 4),
                                  Text('${p['location'] ?? 'Site'} • ${p['member_count'] ?? 0} members', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                  const SizedBox(height: 10),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: OutlinedButton.icon(
                                          onPressed: () => _addMemberDialog(p['id'].toString()),
                                          icon: const Icon(Icons.person_add_alt_1, size: 16),
                                          label: const Text('Add Worker'),
                                        ),
                                      ),
                                      const SizedBox(width: 8),
                                      Expanded(
                                        child: ElevatedButton.icon(
                                          onPressed: () => context.push('/attendance', extra: p),
                                          icon: const Icon(Icons.fact_check_outlined, size: 16),
                                          label: const Text('Attendance'),
                                        ),
                                      ),
                                    ],
                                  ),
                                ],
                              ),
                            ),
                          );
                        }),
                    ],
                  ),
      ),
    );
  }

  Widget _tile(String label, String val, IconData icon, Color fg) {
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Icon(icon, color: fg, size: 22),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(val, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: fg)),
              Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
            ],
          ),
        ],
      ),
    );
  }
}

import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:intl/intl.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../widgets/common_widgets.dart';

class WorkLedgerScreen extends ConsumerStatefulWidget {
  const WorkLedgerScreen({super.key});

  @override
  ConsumerState<WorkLedgerScreen> createState() => _WorkLedgerScreenState();
}

class _WorkLedgerScreenState extends ConsumerState<WorkLedgerScreen> {
  List<Map<String, dynamic>> _entries = [];
  List<Map<String, dynamic>> _employers = [];
  String _period = 'all'; // all | day | week | month
  String _statusFilter = 'all'; // all | pending | partial | paid
  String _employerFilter = 'all';
  String _search = '';
  bool _loading = true;
  bool _fromCache = false;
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
      _fromCache = false;
    });
    final prefs = await SharedPreferences.getInstance();
    try {
      final results = await Future.wait([
        DioClient.instance.get('/work-entries'),
        DioClient.instance.get('/employers'),
      ]);
      final entRaw = DioClient.unwrap(results[0]);
      final empRaw = DioClient.unwrap(results[1]);
      final list = entRaw is Map ? (entRaw['entries'] as List<dynamic>? ?? []) : [];
      final empList = empRaw is Map ? (empRaw['employers'] as List<dynamic>? ?? []) : [];

      await prefs.setString('bh_cached_ledger', jsonEncode(list));
      await prefs.setString('bh_cached_employers', jsonEncode(empList));

      if (!mounted) return;
      setState(() {
        _entries = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _employers = empList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (e) {
      final cached = prefs.getString('bh_cached_ledger');
      if (cached != null && cached.isNotEmpty && mounted) {
        final list = jsonDecode(cached) as List<dynamic>;
        setState(() {
          _entries = list.map((x) => Map<String, dynamic>.from(x as Map)).toList();
          _fromCache = true;
          _loading = false;
        });
      } else if (mounted) {
        setState(() {
          _error = DioClient.extractError(e);
          _loading = false;
        });
      }
    }
  }

  List<Map<String, dynamic>> get _filtered {
    final now = DateTime.now();
    final todayStr = DateFormat('yyyy-MM-dd').format(now);
    final weekAgo = now.subtract(const Duration(days: 7));
    return _entries.where((e) {
      final dStr = e['work_date']?.toString() ?? '';
      final dt = DateTime.tryParse(dStr);
      if (_period == 'day' && dStr != todayStr) return false;
      if (_period == 'week' && (dt == null || dt.isBefore(weekAgo))) return false;
      if (_period == 'month' && (dt == null || dt.month != now.month || dt.year != now.year)) return false;

      if (_statusFilter != 'all' && e['status'] != _statusFilter) return false;
      if (_employerFilter != 'all' && (e['employer_id']?.toString() ?? '') != _employerFilter) return false;

      if (_search.trim().isNotEmpty) {
        final q = _search.toLowerCase();
        final hay = '$dStr ${e['agreed_wage']} ${e['employer_name'] ?? ''} ${e['notes'] ?? ''}'.toLowerCase();
        return hay.contains(q);
      }
      return true;
    }).toList();
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(appSyncProvider).language;
    String t(String k) => Translations.get(lang, k);

    final items = _filtered;
    final totalAgreed = items.fold<num>(0, (s, e) => s + ((e['agreed_wage'] as num?) ?? 0));
    final totalPaid = items.fold<num>(0, (s, e) => s + ((e['paid_amount'] as num?) ?? 0));
    final totalPending = items.fold<num>(0, (s, e) => s + ((e['pending_amount'] as num?) ?? 0));

    final grouped = <String, List<Map<String, dynamic>>>{};
    for (final item in items) {
      final dt = DateTime.tryParse(item['work_date']?.toString() ?? '');
      final key = dt != null ? DateFormat('MMM yyyy').format(dt) : 'Other';
      grouped.putIfAbsent(key, () => []).add(item);
    }

    return Scaffold(
      appBar: AppBar(
        title: Text(t('ledgerTitle')),
        actions: [
          if (_fromCache)
            const Padding(
              padding: EdgeInsets.only(right: 12),
              child: Chip(label: Text('Offline Cache', style: TextStyle(fontSize: 10))),
            ),
        ],
      ),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: () async {
          await context.push('/work/add');
          _load();
        },
        backgroundColor: AppColors.primary,
        foregroundColor: Colors.white,
        icon: const Icon(Icons.add),
        label: Text(t('addWork'), style: const TextStyle(fontWeight: FontWeight.w700)),
      ),
      body: Column(
        children: [
          // Accounts Book Summary Header
          Container(
            color: Colors.white,
            padding: const EdgeInsets.fromLTRB(16, 8, 16, 12),
            child: Column(
              children: [
                Row(
                  children: [
                    _khataSummaryCell(t('agreed'), Formatters.currency(totalAgreed), AppColors.textPrimary),
                    Container(width: 1, height: 28, color: AppColors.border),
                    _khataSummaryCell(t('received'), Formatters.currency(totalPaid), AppColors.primaryDark),
                    Container(width: 1, height: 28, color: AppColors.border),
                    _khataSummaryCell(t('balance'), Formatters.currency(totalPending), const Color(0xFFE65100)),
                  ],
                ),
                const SizedBox(height: 10),
                TextField(
                  onChanged: (v) => setState(() => _search = v),
                  decoration: InputDecoration(
                    hintText: t('searchHint'),
                    prefixIcon: const Icon(Icons.search),
                    contentPadding: const EdgeInsets.symmetric(vertical: 8),
                    border: OutlineInputBorder(borderRadius: BorderRadius.circular(24)),
                    enabledBorder: OutlineInputBorder(borderRadius: BorderRadius.circular(24), borderSide: const BorderSide(color: AppColors.border)),
                  ),
                ),
                const SizedBox(height: 8),
                SingleChildScrollView(
                  scrollDirection: Axis.horizontal,
                  child: Row(
                    children: [
                      _pill(t('all'), 'all', _period, (v) => setState(() => _period = v)),
                      const SizedBox(width: 6),
                      _pill(t('today'), 'day', _period, (v) => setState(() => _period = v)),
                      const SizedBox(width: 6),
                      _pill(t('thisWeek'), 'week', _period, (v) => setState(() => _period = v)),
                      const SizedBox(width: 6),
                      _pill(t('thisMonth'), 'month', _period, (v) => setState(() => _period = v)),
                      const SizedBox(width: 10),
                      _pill(t('pending'), 'pending', _statusFilter, (v) => setState(() => _statusFilter = _statusFilter == v ? 'all' : v)),
                      const SizedBox(width: 6),
                      _pill(t('paid'), 'paid', _statusFilter, (v) => setState(() => _statusFilter = _statusFilter == v ? 'all' : v)),
                    ],
                  ),
                ),
                if (_employers.isNotEmpty) ...[
                  const SizedBox(height: 8),
                  DropdownButtonFormField<String>(
                    initialValue: _employerFilter,
                    decoration: const InputDecoration(
                      contentPadding: EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                      isDense: true,
                    ),
                    items: [
                      DropdownMenuItem(value: 'all', child: Text(t('allEmployers'))),
                      ..._employers.map((emp) => DropdownMenuItem(value: emp['id'].toString(), child: Text(emp['name'].toString()))),
                    ],
                    onChanged: (v) => setState(() => _employerFilter = v ?? 'all'),
                  ),
                ],
              ],
            ),
          ),
          Expanded(
            child: _loading
                ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
                : _error != null
                    ? Padding(padding: const EdgeInsets.all(16), child: ErrorView(message: _error!, onRetry: _load))
                    : items.isEmpty
                        ? Padding(
                            padding: const EdgeInsets.all(16),
                            child: EmptyStateView(
                              title: 'No work entries found',
                              subtitle: 'Add your first work entry by voice or manually.',
                              actionLabel: '+ ${t('addWork')}',
                              onAction: () async {
                                await context.push('/work/add');
                                _load();
                              },
                            ),
                          )
                        : RefreshIndicator(
                            onRefresh: _load,
                            child: ListView(
                              padding: const EdgeInsets.fromLTRB(16, 8, 16, 84),
                              children: grouped.entries.map((group) {
                                return Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Padding(
                                      padding: const EdgeInsets.symmetric(vertical: 8),
                                      child: Text(group.key, style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.textSecondary)),
                                    ),
                                    ...group.value.map((entry) {
                                      final agreed = (entry['agreed_wage'] as num?) ?? 0;
                                      final paid = (entry['paid_amount'] as num?) ?? 0;
                                      final pending = (entry['pending_amount'] as num?) ?? 0;
                                      final isPaid = pending == 0 || entry['status'] == 'paid';
                                      final isConfirmed = entry['verification_status'] == 'employer_confirmed';
                                      final empName = entry['employer_name']?.toString();

                                      return Padding(
                                        padding: const EdgeInsets.only(bottom: 10),
                                        child: AppCard(
                                          padding: const EdgeInsets.all(12),
                                          onTap: () async {
                                            await context.push('/ledger/${entry['id']}');
                                            _load();
                                          },
                                          child: Column(
                                            crossAxisAlignment: CrossAxisAlignment.start,
                                            children: [
                                              Row(
                                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                children: [
                                                  Text(Formatters.dateShort(entry['work_date']?.toString()), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
                                                  StatusBadge(
                                                    label: isConfirmed ? 'Employer Confirmed' : 'Worker Reported',
                                                    variant: isConfirmed ? 'confirmed' : 'pending',
                                                  ),
                                                ],
                                              ),
                                              const SizedBox(height: 4),
                                              Text(
                                                '${empName ?? 'Self / Site'} • ${entry['wage_type']?.toString().toUpperCase() ?? 'DAILY'} • ${entry['working_hours'] ?? 8}h',
                                                style: const TextStyle(fontSize: 12, color: AppColors.textSecondary),
                                              ),
                                              const Divider(height: 16),
                                              Row(
                                                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                                children: [
                                                  _miniCol(t('agreed'), Formatters.currency(agreed), AppColors.textPrimary),
                                                  _miniCol(t('received'), Formatters.currency(paid), AppColors.primaryDark),
                                                  _miniCol(t('balance'), isPaid ? '₹0 ✓' : Formatters.currency(pending), isPaid ? AppColors.primaryDark : const Color(0xFFE65100)),
                                                ],
                                              ),
                                            ],
                                          ),
                                        ),
                                      );
                                    }),
                                  ],
                                );
                              }).toList(),
                            ),
                          ),
          ),
        ],
      ),
    );
  }

  Widget _khataSummaryCell(String label, String val, Color color) {
    return Expanded(
      child: Column(
        children: [
          Text(label, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
          Text(val, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: color)),
        ],
      ),
    );
  }

  Widget _miniCol(String label, String val, Color color) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 10, color: AppColors.textMuted)),
        Text(val, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800, color: color)),
      ],
    );
  }

  Widget _pill(String label, String value, String current, void Function(String) onTap) {
    final active = current == value;
    return GestureDetector(
      onTap: () => onTap(value),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 13, vertical: 6),
        decoration: BoxDecoration(
          color: active ? AppColors.primaryDark : Colors.white,
          borderRadius: BorderRadius.circular(20),
          border: Border.all(color: active ? AppColors.primaryDark : AppColors.border),
        ),
        child: Text(label, style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: active ? Colors.white : AppColors.textSecondary)),
      ),
    );
  }
}

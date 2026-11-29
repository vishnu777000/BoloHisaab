import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../widgets/common_widgets.dart';

class WorkEntryDetailScreen extends ConsumerStatefulWidget {
  final String entryId;
  const WorkEntryDetailScreen({super.key, required this.entryId});

  @override
  ConsumerState<WorkEntryDetailScreen> createState() => _WorkEntryDetailScreenState();
}

class _WorkEntryDetailScreenState extends ConsumerState<WorkEntryDetailScreen> {
  Map<String, dynamic>? _entry;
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
      final res = await DioClient.instance.get('/work-entries/${widget.entryId}');
      if (!mounted) return;
      setState(() {
        _entry = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = DioClient.extractError(e);
        _loading = false;
      });
    }
  }

  Future<void> _delete() async {
    final confirm = await showDialog<bool>(
      context: context,
      builder: (_) => AlertDialog(
        title: const Text('Delete Work Entry?'),
        content: const Text('Audit history will be preserved.'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
          TextButton(onPressed: () => Navigator.pop(context, true), child: const Text('Delete', style: TextStyle(color: AppColors.danger))),
        ],
      ),
    );
    if (confirm != true) return;
    try {
      await DioClient.instance.delete('/work-entries/${widget.entryId}');
      if (mounted) context.pop();
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(DioClient.extractError(e))));
    }
  }

  Future<void> _requestAck() async {
    try {
      await DioClient.instance.post('/acknowledgements', data: {
        'work_entry_id': _entry!['id'],
        'employer_id': _entry!['employer_id'],
      });
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Acknowledgement request sent!')));
    } catch (e) {
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(DioClient.extractError(e))));
    }
  }

  @override
  Widget build(BuildContext context) {
    final lang = ref.watch(appSyncProvider).language;
    String t(String k) => Translations.get(lang, k);

    final agreed = (_entry?['agreed_wage'] as num?) ?? 0;
    final paid = (_entry?['paid_amount'] as num?) ?? 0;
    final pending = (_entry?['pending_amount'] as num?) ?? (agreed - paid).clamp(0, agreed);

    return Scaffold(
      appBar: AppBar(
        title: Text(t('workDetails')),
        actions: [
          if (_entry != null)
            IconButton(
              icon: const Icon(Icons.edit_outlined),
              onPressed: () async {
                await context.push('/work/edit', extra: _entry);
                _load();
              },
            ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator(color: AppColors.primary))
          : _error != null
              ? Padding(padding: const EdgeInsets.all(16), child: ErrorView(message: _error!, onRetry: _load))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    AppCard(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(_entry!['wage_type']?.toString().toUpperCase() ?? 'DAILY', style: const TextStyle(fontSize: 11, color: AppColors.textMuted, fontWeight: FontWeight.w700)),
                              StatusBadge(
                                label: pending == 0 ? t('paid') : paid > 0 ? t('partial') : t('pending'),
                                variant: pending == 0 ? 'paid' : paid > 0 ? 'partial' : 'pending',
                              ),
                            ],
                          ),
                          const SizedBox(height: 14),
                          _infoRow(Icons.calendar_today, 'Work Date', Formatters.dateLong(_entry!['work_date']?.toString())),
                          const SizedBox(height: 12),
                          _infoRow(Icons.access_time, t('totalHours'), '${Formatters.timeRange(_entry!['start_time']?.toString(), _entry!['end_time']?.toString())} (${_entry!['working_hours'] ?? 8} hrs)'),
                          if (_entry!['employer_name'] != null) ...[
                            const SizedBox(height: 12),
                            _infoRow(Icons.business, t('employer'), _entry!['employer_name'].toString()),
                          ],
                          const Divider(height: 28),
                          Row(
                            children: [
                              _amountBox(t('agreed'), Formatters.currency(agreed), Colors.grey.shade100, AppColors.textPrimary),
                              const SizedBox(width: 8),
                              _amountBox(t('received'), Formatters.currency(paid), AppColors.primaryLight, AppColors.primaryDark),
                              const SizedBox(width: 8),
                              _amountBox(t('balance'), Formatters.currency(pending), const Color(0xFFFFF8E1), const Color(0xFFE65100)),
                            ],
                          ),
                          if ((_entry!['notes'] ?? '').toString().isNotEmpty) ...[
                            const Divider(height: 24),
                            Text(_entry!['notes'].toString(), style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
                          ],
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    if (pending > 0) ...[
                      ElevatedButton.icon(
                        onPressed: () async {
                          await context.push('/payments/add');
                          _load();
                        },
                        icon: const Icon(Icons.account_balance_wallet_outlined),
                        label: Text(t('recordPayment')),
                      ),
                      const SizedBox(height: 10),
                    ],
                    if (_entry!['employer_id'] != null) ...[
                      OutlinedButton.icon(
                        onPressed: _requestAck,
                        style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48), foregroundColor: AppColors.primaryDark, side: const BorderSide(color: AppColors.primary)),
                        icon: const Icon(Icons.verified_outlined),
                        label: Text(t('employerAck')),
                      ),
                      const SizedBox(height: 10),
                    ],
                    Row(
                      children: [
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: () async {
                              await context.push('/work/edit', extra: _entry);
                              _load();
                            },
                            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48)),
                            icon: const Icon(Icons.edit_outlined),
                            label: Text(t('edit')),
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: OutlinedButton.icon(
                            onPressed: _delete,
                            style: OutlinedButton.styleFrom(minimumSize: const Size(0, 48), foregroundColor: AppColors.danger, side: const BorderSide(color: AppColors.danger)),
                            icon: const Icon(Icons.delete_outline),
                            label: const Text('Delete'),
                          ),
                        ),
                      ],
                    ),
                  ],
                ),
    );
  }

  Widget _infoRow(IconData icon, String label, String value) {
    return Row(
      children: [
        Icon(icon, size: 20, color: AppColors.primaryDark),
        const SizedBox(width: 12),
        Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(label, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
            Text(value, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
          ],
        ),
      ],
    );
  }

  Widget _amountBox(String label, String val, Color bg, Color fg) {
    return Expanded(
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10),
        decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(10)),
        child: Column(
          children: [
            Text(label, style: TextStyle(fontSize: 11, color: fg)),
            const SizedBox(height: 2),
            Text(val, style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: fg)),
          ],
        ),
      ),
    );
  }
}

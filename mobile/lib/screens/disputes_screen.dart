import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class DisputesScreen extends StatefulWidget {
  const DisputesScreen({super.key});

  @override
  State<DisputesScreen> createState() => _DisputesScreenState();
}

class _DisputesScreenState extends State<DisputesScreen> {
  List<Map<String, dynamic>> _disputes = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/v1/disputes');
      final data = DioClient.unwrap(res);
      final list = data is Map && data['disputes'] is List ? data['disputes'] as List : [];
      if (mounted) {
        setState(() {
          _disputes = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _openCreateDialog() async {
    String type = 'incorrect_wage';
    final expCtrl = TextEditingController();
    final recCtrl = TextEditingController();
    final descCtrl = TextEditingController();

    final created = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDlg) => AlertDialog(
          title: const Text('Report Wage Discrepancy'),
          content: SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                DropdownButtonFormField<String>(
                  initialValue: type,
                  decoration: const InputDecoration(labelText: 'Issue Type'),
                  items: const [
                    DropdownMenuItem(value: 'incorrect_wage', child: Text('Incorrect Wage')),
                    DropdownMenuItem(value: 'missing_payment', child: Text('Missing Payment')),
                    DropdownMenuItem(value: 'hours_mismatch', child: Text('Hours Mismatch')),
                    DropdownMenuItem(value: 'other', child: Text('Other')),
                  ],
                  onChanged: (v) => setDlg(() => type = v ?? 'incorrect_wage'),
                ),
                const SizedBox(height: 8),
                TextField(controller: expCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Expected Amount (₹)')),
                const SizedBox(height: 8),
                TextField(controller: recCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Recorded Amount (₹)')),
                const SizedBox(height: 8),
                TextField(controller: descCtrl, maxLines: 3, decoration: const InputDecoration(labelText: 'Explanation / Details')),
              ],
            ),
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            FilledButton(
              onPressed: () async {
                if (descCtrl.text.trim().isEmpty) return;
                try {
                  await DioClient.instance.post('/v1/disputes', data: {
                    'dispute_type': type,
                    'expected_amount': int.tryParse(expCtrl.text.trim()) ?? 0,
                    'recorded_amount': int.tryParse(recCtrl.text.trim()) ?? 0,
                    'description': descCtrl.text.trim(),
                  });
                  if (ctx.mounted) Navigator.pop(ctx, true);
                } catch (_) {}
              },
              child: const Text('Submit'),
            ),
          ],
        ),
      ),
    );
    expCtrl.dispose();
    recCtrl.dispose();
    descCtrl.dispose();
    if (created == true) _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Wage Dispute Centre')),
      floatingActionButton: FloatingActionButton.extended(
        onPressed: _openCreateDialog,
        icon: const Icon(Icons.report_problem_outlined),
        label: const Text('Report Issue'),
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  Container(
                    padding: const EdgeInsets.all(12),
                    margin: const EdgeInsets.only(bottom: 12),
                    decoration: BoxDecoration(
                      color: const Color(0xFFFFF8E1),
                      borderRadius: BorderRadius.circular(10),
                      border: Border.all(color: const Color(0xFFFFE082)),
                    ),
                    child: const Text(
                      'Note: BoloHisaab maintains your discrepancy history for coordination and transparency; it does not provide legal arbitration.',
                      style: TextStyle(fontSize: 12, color: AppColors.textPrimary),
                    ),
                  ),
                  if (_disputes.isEmpty)
                    const EmptyStateView(
                      title: 'No wage discrepancies reported',
                      subtitle: 'Tap "Report Issue" if a wage or payment record does not match.',
                    )
                  else
                    ..._disputes.map((d) => Padding(
                          padding: const EdgeInsets.only(bottom: 10),
                          child: AppCard(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                                  children: [
                                    Text(d['dispute_type'].toString().replaceAll('_', ' ').toUpperCase(),
                                        style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13)),
                                    StatusBadge(
                                      label: d['status'].toString().replaceAll('_', ' '),
                                      variant: d['status'] == 'resolved' || d['status'] == 'closed' ? 'paid' : 'pending',
                                    ),
                                  ],
                                ),
                                const SizedBox(height: 6),
                                Text(d['description']?.toString() ?? '', style: const TextStyle(fontSize: 14)),
                                const SizedBox(height: 6),
                                Text(
                                  'Expected: ${Formatters.currency(d['expected_amount'] as num?)}  •  Recorded: ${Formatters.currency(d['recorded_amount'] as num?)}',
                                  style: const TextStyle(fontSize: 12, color: AppColors.textSecondary, fontWeight: FontWeight.w600),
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

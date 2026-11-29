import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class PaymentsScreen extends StatefulWidget {
  const PaymentsScreen({super.key});

  @override
  State<PaymentsScreen> createState() => _PaymentsScreenState();
}

class _PaymentsScreenState extends State<PaymentsScreen> {
  String _tab = 'payments';
  List<Map<String, dynamic>> _payments = [];
  List<Map<String, dynamic>> _acks = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final payRes = await DioClient.instance.get('/payments');
      dynamic aRaw = {'acknowledgements': []};
      try {
        final ackRes = await DioClient.instance.get('/acknowledgements');
        aRaw = DioClient.unwrap(ackRes);
      } catch (_) {}

      if (!mounted) return;
      final pRaw = DioClient.unwrap(payRes);
      final pList = pRaw is Map ? (pRaw['payments'] as List<dynamic>? ?? []) : [];
      final aList = aRaw is Map ? (aRaw['acknowledgements'] as List<dynamic>? ?? []) : [];

      setState(() {
        _payments = pList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _acks = aList.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Payments'),
        actions: [
          TextButton.icon(
            onPressed: () async {
              await context.push('/payments/add');
              _load();
            },
            icon: const Icon(Icons.add, color: AppColors.primaryDark),
            label: const Text('Add', style: TextStyle(color: AppColors.primaryDark, fontWeight: FontWeight.w700)),
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: Colors.grey.shade200, borderRadius: BorderRadius.circular(24)),
              child: Row(children: [_segTab('Payments', 'payments'), _segTab('Acknowledgement', 'ack')]),
            ),
            const SizedBox(height: 12),
            AppCard(
              color: const Color(0xFFFFF8E1),
              borderColor: const Color(0xFFFFE082),
              padding: const EdgeInsets.all(12),
              onTap: () => context.push('/advances'),
              child: const Row(
                children: [
                  Icon(Icons.monetization_on_outlined, color: Color(0xFFB26A00)),
                  SizedBox(width: 10),
                  Expanded(child: Text('Manage Advances & Deductions', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 13))),
                  Text('Open →', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: Color(0xFFB26A00))),
                ],
              ),
            ),
            const SizedBox(height: 16),
            if (_loading)
              const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()))
            else if (_tab == 'payments') ...[
              const Text('Payment History', style: TextStyle(fontWeight: FontWeight.w700, color: AppColors.textSecondary)),
              const SizedBox(height: 10),
              if (_payments.isEmpty)
                EmptyStateView(
                  title: 'No payments recorded',
                  subtitle: 'Record payments received from your contractor.',
                  actionLabel: 'Record Payment',
                  onAction: () async {
                    await context.push('/payments/add');
                    _load();
                  },
                )
              else
                ..._payments.map((p) {
                  final confirmed = p['verification_status'] == 'employer_confirmed';
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: AppCard(
                      padding: const EdgeInsets.all(14),
                      onTap: () => context.push('/payments/${p['id']}'),
                      child: Row(
                        children: [
                          Container(
                            width: 40,
                            height: 40,
                            decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(10)),
                            child: const Icon(Icons.account_balance_wallet_outlined, color: AppColors.primaryDark, size: 20),
                          ),
                          const SizedBox(width: 12),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(Formatters.currency(p['amount'] as num?), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                                Text('Received on ${Formatters.dateLong(p['payment_date']?.toString())}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                              ],
                            ),
                          ),
                          Icon(confirmed ? Icons.check_circle : Icons.schedule, color: confirmed ? AppColors.primary : AppColors.accentAmber),
                        ],
                      ),
                    ),
                  );
                }),
              const SizedBox(height: 12),
              AppCard(
                color: AppColors.primaryLight.withValues(alpha: 0.7),
                borderColor: const Color(0xFFC8E6C9),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Get Acknowledgement', style: TextStyle(fontWeight: FontWeight.w800)),
                    const SizedBox(height: 4),
                    const Text('Ask your employer to confirm your payment.', style: TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                    const SizedBox(height: 12),
                    ElevatedButton(onPressed: () => context.push('/acknowledgements'), child: const Text('Send Acknowledgement Request')),
                  ],
                ),
              ),
            ] else ...[
              if (_acks.isEmpty)
                EmptyStateView(
                  title: 'No acknowledgements yet',
                  subtitle: 'Request employer confirmation for your work entries.',
                  actionLabel: 'Open Acknowledgements',
                  onAction: () => context.push('/acknowledgements'),
                )
              else
                ..._acks.map((a) => Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        child: Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(a['employer_name']?.toString() ?? 'Employer', style: const TextStyle(fontWeight: FontWeight.w700)),
                            StatusBadge(label: a['acknowledgement_status'].toString(), variant: a['acknowledgement_status'].toString()),
                          ],
                        ),
                      ),
                    )),
            ],
          ],
        ),
      ),
    );
  }

  Widget _segTab(String label, String val) {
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

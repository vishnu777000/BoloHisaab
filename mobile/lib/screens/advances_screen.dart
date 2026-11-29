import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class AdvancesScreen extends StatefulWidget {
  const AdvancesScreen({super.key});

  @override
  State<AdvancesScreen> createState() => _AdvancesScreenState();
}

class _AdvancesScreenState extends State<AdvancesScreen> {
  List<Map<String, dynamic>> _advances = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/advances');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['advances'] as List<dynamic>? ?? []) : [];
      if (!mounted) return;
      setState(() {
        _advances = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _markRepaid(Map<String, dynamic> adv) async {
    await DioClient.instance.put('/advances/${adv['id']}', data: {
      'repaid_amount': adv['amount'],
      'repayment_status': 'repaid',
    });
    _load();
  }

  @override
  Widget build(BuildContext context) {
    final pendingTotal = _advances
        .where((a) => a['repayment_status'] != 'repaid')
        .fold<num>(0, (sum, a) => sum + ((a['amount'] as num?) ?? 0) - ((a['repaid_amount'] as num?) ?? 0));

    return Scaffold(
      appBar: AppBar(
        title: const Text('Advances'),
        actions: [
          IconButton(
            icon: const Icon(Icons.add),
            onPressed: () async {
              await context.push('/advances/add');
              _load();
            },
          ),
        ],
      ),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : ListView(
              padding: const EdgeInsets.all(16),
              children: [
                AppCard(
                  color: const Color(0xFFFFF8E1),
                  borderColor: const Color(0xFFFFE082),
                  child: Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text('Outstanding Advances', style: TextStyle(fontSize: 12, color: Color(0xFFB26A00))),
                          Text(Formatters.currency(pendingTotal), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Color(0xFFE65100))),
                        ],
                      ),
                      const Icon(Icons.monetization_on_outlined, size: 34, color: Color(0xFFB26A00)),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                if (_advances.isEmpty)
                  EmptyStateView(
                    title: 'No advances recorded',
                    subtitle: 'Advances are tracked separately from regular wage payments.',
                    actionLabel: 'Record Advance',
                    onAction: () async {
                      await context.push('/advances/add');
                      _load();
                    },
                  )
                else
                  ..._advances.map((a) {
                    final isRepaid = a['repayment_status'] == 'repaid';
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 10),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(Formatters.currency(a['amount'] as num?), style: const TextStyle(fontSize: 17, fontWeight: FontWeight.w800)),
                                StatusBadge(label: a['repayment_status'].toString(), variant: isRepaid ? 'paid' : 'pending'),
                              ],
                            ),
                            const SizedBox(height: 4),
                            Text('Date: ${Formatters.dateLong(a['advance_date']?.toString())}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                            if (!isRepaid) ...[
                              const SizedBox(height: 10),
                              OutlinedButton(onPressed: () => _markRepaid(a), child: const Text('Mark as Repaid')),
                            ],
                          ],
                        ),
                      ),
                    );
                  }),
              ],
            ),
    );
  }
}

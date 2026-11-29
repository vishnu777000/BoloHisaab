import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class ExpensesScreen extends StatefulWidget {
  const ExpensesScreen({super.key});

  @override
  State<ExpensesScreen> createState() => _ExpensesScreenState();
}

class _ExpensesScreenState extends State<ExpensesScreen> {
  List<Map<String, dynamic>> _expenses = [];
  num _total = 0;
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/expenses');
      final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
      final list = data['expenses'] as List<dynamic>? ?? [];
      if (mounted) {
        setState(() {
          _expenses = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _total = (data['total_expense'] as num?) ?? 0;
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _addExpenseDialog() async {
    final amtCtrl = TextEditingController();
    final noteCtrl = TextEditingController();
    String cat = 'food';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Add Personal Expense'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: cat,
                items: const [
                  DropdownMenuItem(value: 'food', child: Text('Food')),
                  DropdownMenuItem(value: 'travel', child: Text('Travel')),
                  DropdownMenuItem(value: 'tools', child: Text('Tools')),
                  DropdownMenuItem(value: 'family', child: Text('Family')),
                  DropdownMenuItem(value: 'medical', child: Text('Medical')),
                  DropdownMenuItem(value: 'other', child: Text('Other')),
                ],
                onChanged: (v) => setS(() => cat = v ?? 'food'),
              ),
              const SizedBox(height: 10),
              TextField(controller: amtCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount (₹)')),
              const SizedBox(height: 10),
              TextField(controller: noteCtrl, decoration: const InputDecoration(labelText: 'Notes (Optional)')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Save')),
          ],
        ),
      ),
    );
    if (ok == true && (int.tryParse(amtCtrl.text) ?? 0) > 0) {
      await DioClient.instance.post('/expenses', data: {
        'category': cat,
        'amount': int.parse(amtCtrl.text),
        'notes': noteCtrl.text.trim(),
      });
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Personal Expenses'),
        actions: [IconButton(onPressed: _addExpenseDialog, icon: const Icon(Icons.add))],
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
                          const Text('Total Personal Expenses', style: TextStyle(fontSize: 12, color: Color(0xFFB26A00))),
                          Text(Formatters.currency(_total), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800, color: Color(0xFFE65100))),
                          const Text('Kept separate from wage accounting', style: TextStyle(fontSize: 11, color: AppColors.textSecondary)),
                        ],
                      ),
                      const Icon(Icons.receipt_long_outlined, size: 32, color: Color(0xFFB26A00)),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                if (_expenses.isEmpty)
                  EmptyStateView(
                    title: 'No personal expenses yet',
                    subtitle: 'Track food, travel, tools, or family expenses separately from your wages.',
                    actionLabel: 'Add Expense',
                    onAction: _addExpenseDialog,
                  )
                else
                  ..._expenses.map((e) => Padding(
                        padding: const EdgeInsets.only(bottom: 10),
                        child: AppCard(
                          padding: const EdgeInsets.all(12),
                          child: Row(
                            children: [
                              CircleAvatar(
                                backgroundColor: AppColors.primaryLight,
                                child: Text(e['category'].toString()[0].toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(e['category'].toString().toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                                    Text('${Formatters.dateLong(e['expense_date']?.toString())}${(e['notes'] ?? '').toString().isNotEmpty ? ' • ${e['notes']}' : ''}',
                                        style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                                  ],
                                ),
                              ),
                              Text(Formatters.currency(e['amount'] as num?), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                              IconButton(
                                icon: const Icon(Icons.delete_outline, size: 18, color: AppColors.danger),
                                onPressed: () async {
                                  await DioClient.instance.delete('/expenses/${e['id']}');
                                  _load();
                                },
                              ),
                            ],
                          ),
                        ),
                      )),
              ],
            ),
    );
  }
}

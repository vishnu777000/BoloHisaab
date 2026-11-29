import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/constants.dart';
import '../core/database/local_db.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';

class AddPaymentScreen extends ConsumerStatefulWidget {
  const AddPaymentScreen({super.key});

  @override
  ConsumerState<AddPaymentScreen> createState() => _AddPaymentScreenState();
}

class _AddPaymentScreenState extends ConsumerState<AddPaymentScreen> {
  final _amountCtrl = TextEditingController();
  final _dateCtrl = TextEditingController(text: DateTime.now().toIso8601String().split('T').first);
  final _notesCtrl = TextEditingController();
  String _method = 'cash';
  bool _saving = false;

  @override
  void dispose() {
    _amountCtrl.dispose();
    _dateCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    final sync = ref.read(appSyncProvider);
    setState(() => _saving = true);
    final clientSyncId = 'pay_${DateTime.now().millisecondsSinceEpoch}';
    final payload = {
      'client_sync_id': clientSyncId,
      'amount': int.tryParse(_amountCtrl.text) ?? 0,
      'payment_date': _dateCtrl.text.trim(),
      'payment_method': _method,
      'payment_type': 'wage',
      'notes': _notesCtrl.text.trim(),
    };
    try {
      if (!sync.isOnline) {
        await LocalDatabase.enqueueSync('CREATE_PAYMENT', clientSyncId, payload);
        await ref.read(appSyncProvider.notifier).refreshPending();
      } else {
        await DioClient.instance.post('/payments', data: payload);
      }
      if (mounted) context.pop();
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Record Payment')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Amount Received (₹)', prefixIcon: Icon(Icons.currency_rupee))),
          const SizedBox(height: 14),
          TextField(controller: _dateCtrl, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)', prefixIcon: Icon(Icons.calendar_today))),
          const SizedBox(height: 14),
          const Text('Payment Method', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: AppConstants.paymentMethods.map((m) {
              return ChoiceChip(
                label: Text(m.toUpperCase().replaceAll('_', ' ')),
                selected: _method == m,
                selectedColor: AppColors.primaryLight,
                onSelected: (_) => setState(() => _method = m),
              );
            }).toList(),
          ),
          const SizedBox(height: 14),
          TextField(controller: _notesCtrl, decoration: const InputDecoration(labelText: 'Notes (Optional)')),
          const SizedBox(height: 24),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: _saving
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : const Text('Save Payment'),
          ),
        ],
      ),
    );
  }
}

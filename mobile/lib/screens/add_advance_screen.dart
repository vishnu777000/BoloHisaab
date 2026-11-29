import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';

class AddAdvanceScreen extends StatefulWidget {
  const AddAdvanceScreen({super.key});

  @override
  State<AddAdvanceScreen> createState() => _AddAdvanceScreenState();
}

class _AddAdvanceScreenState extends State<AddAdvanceScreen> {
  final _amountCtrl = TextEditingController();
  final _dateCtrl = TextEditingController(text: DateTime.now().toIso8601String().split('T').first);
  final _purposeCtrl = TextEditingController();
  bool _saving = false;

  @override
  void dispose() {
    _amountCtrl.dispose();
    _dateCtrl.dispose();
    _purposeCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await DioClient.instance.post('/advances', data: {
        'amount': int.tryParse(_amountCtrl.text) ?? 0,
        'advance_date': _dateCtrl.text.trim(),
        'purpose': _purposeCtrl.text.trim(),
      });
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
      appBar: AppBar(title: const Text('Record Advance')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _amountCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Advance Amount (₹)', prefixIcon: Icon(Icons.currency_rupee))),
          const SizedBox(height: 14),
          TextField(controller: _dateCtrl, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)', prefixIcon: Icon(Icons.calendar_today))),
          const SizedBox(height: 14),
          TextField(controller: _purposeCtrl, decoration: const InputDecoration(labelText: 'Purpose / Notes (Optional)')),
          const SizedBox(height: 24),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: _saving
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : const Text('Save Advance'),
          ),
        ],
      ),
    );
  }
}

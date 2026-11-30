import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/location_picker_field.dart';

class EditProfileScreen extends ConsumerStatefulWidget {
  const EditProfileScreen({super.key});

  @override
  ConsumerState<EditProfileScreen> createState() => _EditProfileScreenState();
}

class _EditProfileScreenState extends ConsumerState<EditProfileScreen> {
  late final TextEditingController _nameCtrl;
  late final TextEditingController _workTypeCtrl;
  late final TextEditingController _locationCtrl;
  late final TextEditingController _wageCtrl;
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final user = ref.read(authProvider).user ?? {};
    _nameCtrl = TextEditingController(text: user['name']?.toString() ?? '');
    _workTypeCtrl = TextEditingController(text: user['work_type']?.toString() ?? '');
    _locationCtrl = TextEditingController(text: user['location']?.toString() ?? '');
    _wageCtrl = TextEditingController(text: user['default_daily_wage']?.toString() ?? '');
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _workTypeCtrl.dispose();
    _locationCtrl.dispose();
    _wageCtrl.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() => _saving = true);
    try {
      await ref.read(authProvider.notifier).updateProfile({
        'name': _nameCtrl.text.trim(),
        'work_type': _workTypeCtrl.text.trim(),
        'location': _locationCtrl.text.trim(),
        'default_daily_wage': int.tryParse(_wageCtrl.text) ?? 0,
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
      appBar: AppBar(title: const Text('My Profile')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _nameCtrl, decoration: const InputDecoration(labelText: 'Full Name')),
          const SizedBox(height: 14),
          TextField(controller: _workTypeCtrl, decoration: const InputDecoration(labelText: 'Type of Work')),
          const SizedBox(height: 14),
          LocationPickerField(controller: _locationCtrl, label: 'Location / City & Area'),
          const SizedBox(height: 14),
          TextField(controller: _wageCtrl, keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Default Daily Wage (₹)')),
          const SizedBox(height: 24),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: _saving
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : const Text('Save Profile'),
          ),
        ],
      ),
    );
  }
}

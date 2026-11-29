import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../features/auth/providers/auth_provider.dart';

class RoleSelectionScreen extends ConsumerStatefulWidget {
  final bool fromProfile;
  const RoleSelectionScreen({super.key, this.fromProfile = false});

  @override
  ConsumerState<RoleSelectionScreen> createState() => _RoleSelectionScreenState();
}

class _RoleSelectionScreenState extends ConsumerState<RoleSelectionScreen> {
  String _selectedRole = 'worker';
  bool _saving = false;

  @override
  void initState() {
    super.initState();
    final current = ref.read(authProvider).user?['role']?.toString();
    if (current == 'worker' || current == 'contractor' || current == 'supervisor') {
      _selectedRole = current!;
    }
  }

  Future<void> _continue() async {
    setState(() => _saving = true);
    try {
      final res = await DioClient.instance.put('/users/role', data: {'role': _selectedRole});
      final updated = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
      await ref.read(authProvider.notifier).updateProfile(updated);
      if (!mounted) return;
      if (widget.fromProfile) {
        context.pop();
      } else {
        context.go('/home');
      }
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
    final roles = [
      ('worker', 'Worker', 'Daily-wage labourer, mason, electrician, helper', Icons.engineering_outlined),
      ('contractor', 'Contractor', 'Manage projects, teams, attendance & wages', Icons.business_center_outlined),
      ('supervisor', 'Supervisor', 'Mark daily site attendance & manage tasks', Icons.assignment_ind_outlined),
    ];

    return Scaffold(
      backgroundColor: Colors.white,
      appBar: widget.fromProfile ? AppBar(title: const Text('Select Role')) : null,
      body: SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            children: [
              const SizedBox(height: 16),
              const Text('Who are you?', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              const Text('Choose your primary role in BoloHisaab', style: TextStyle(fontSize: 13, color: AppColors.textSecondary)),
              const SizedBox(height: 28),
              ...roles.map((r) {
                final selected = _selectedRole == r.$1;
                return Padding(
                  padding: const EdgeInsets.only(bottom: 14),
                  child: InkWell(
                    onTap: () => setState(() => _selectedRole = r.$1),
                    borderRadius: BorderRadius.circular(14),
                    child: Container(
                      padding: const EdgeInsets.all(16),
                      decoration: BoxDecoration(
                        color: selected ? AppColors.primaryLight.withValues(alpha: 0.6) : Colors.white,
                        borderRadius: BorderRadius.circular(14),
                        border: Border.all(color: selected ? AppColors.primary : AppColors.border, width: selected ? 2 : 1),
                      ),
                      child: Row(
                        children: [
                          CircleAvatar(
                            radius: 24,
                            backgroundColor: selected ? AppColors.primary : AppColors.primaryLight,
                            child: Icon(r.$4, color: selected ? Colors.white : AppColors.primaryDark, size: 24),
                          ),
                          const SizedBox(width: 14),
                          Expanded(
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(r.$2, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                                const SizedBox(height: 2),
                                Text(r.$3, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                              ],
                            ),
                          ),
                          Icon(selected ? Icons.check_circle : Icons.radio_button_unchecked, color: selected ? AppColors.primary : AppColors.textMuted),
                        ],
                      ),
                    ),
                  ),
                );
              }),
              const Spacer(),
              ElevatedButton(
                onPressed: _saving ? null : _continue,
                child: _saving
                    ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                    : const Text('Continue'),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

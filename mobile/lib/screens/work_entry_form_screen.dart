import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../core/api/dio_client.dart';
import '../core/database/local_db.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../core/utils/wage_calculator.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';

class WorkEntryFormScreen extends ConsumerStatefulWidget {
  final Map<String, dynamic>? existing;
  final Map<String, dynamic>? prefill;

  const WorkEntryFormScreen({super.key, this.existing, this.prefill});

  @override
  ConsumerState<WorkEntryFormScreen> createState() => _WorkEntryFormScreenState();
}

class _WorkEntryFormScreenState extends ConsumerState<WorkEntryFormScreen> {
  late final TextEditingController _dateCtrl;
  late final TextEditingController _startCtrl;
  late final TextEditingController _endCtrl;
  late final TextEditingController _breakCtrl;
  late final TextEditingController _hourlyRateCtrl;
  late final TextEditingController _wageCtrl;
  late final TextEditingController _overtimeCtrl;
  late final TextEditingController _receivedCtrl;
  late final TextEditingController _notesCtrl;

  List<Map<String, dynamic>> _employers = [];
  String? _selectedEmployerId;
  String _wageType = 'daily';
  bool _saving = false;

  bool get isEdit => widget.existing != null;

  @override
  void initState() {
    super.initState();
    final src = widget.existing ?? widget.prefill ?? {};
    final defaultWage = ref.read(authProvider).user?['default_daily_wage'] ?? 600;
    final today = DateTime.now().toIso8601String().split('T').first;

    _dateCtrl = TextEditingController(text: (src['work_date'] ?? today).toString());
    _startCtrl = TextEditingController(text: (src['start_time'] ?? '08:00').toString());
    _endCtrl = TextEditingController(text: (src['end_time'] ?? '17:00').toString());
    _breakCtrl = TextEditingController(text: (src['break_duration'] ?? 60).toString());
    _hourlyRateCtrl = TextEditingController(text: '80');
    _wageCtrl = TextEditingController(text: (src['agreed_wage'] ?? defaultWage).toString());
    _overtimeCtrl = TextEditingController(text: '0');
    _receivedCtrl = TextEditingController(text: (src['amount_received'] ?? src['paid_amount'] ?? 0).toString());
    _notesCtrl = TextEditingController(text: (src['notes'] ?? '').toString());
    _wageType = (src['wage_type'] ?? 'daily').toString();
    _selectedEmployerId = src['employer_id']?.toString();

    _loadEmployers();
  }

  Future<void> _loadEmployers() async {
    try {
      final res = await DioClient.instance.get('/employers');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['employers'] as List<dynamic>? ?? []) : [];
      if (mounted) {
        setState(() => _employers = list.map((e) => Map<String, dynamic>.from(e as Map)).toList());
      }
    } catch (_) {}
  }

  Future<void> _addEmployerDialog() async {
    final nameCtrl = TextEditingController();
    final locCtrl = TextEditingController();
    final created = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Add Employer / Contractor'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(controller: nameCtrl, decoration: const InputDecoration(labelText: 'Employer Name')),
            const SizedBox(height: 10),
            TextField(controller: locCtrl, decoration: const InputDecoration(labelText: 'Site / Location')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Add'),
          ),
        ],
      ),
    );
    if (created == true && nameCtrl.text.trim().isNotEmpty) {
      try {
        final res = await DioClient.instance.post('/employers', data: {
          'name': nameCtrl.text.trim(),
          'location': locCtrl.text.trim(),
        });
        final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
        await _loadEmployers();
        if (mounted) setState(() => _selectedEmployerId = data['id']?.toString());
      } catch (_) {}
    }
  }

  @override
  void dispose() {
    _dateCtrl.dispose();
    _startCtrl.dispose();
    _endCtrl.dispose();
    _breakCtrl.dispose();
    _hourlyRateCtrl.dispose();
    _wageCtrl.dispose();
    _overtimeCtrl.dispose();
    _receivedCtrl.dispose();
    _notesCtrl.dispose();
    super.dispose();
  }

  void _recalcHourlyWage() {
    if (_wageType == 'hourly') {
      final breakMins = int.tryParse(_breakCtrl.text) ?? 60;
      final hours = WageCalculator.calculateHours(_startCtrl.text, _endCtrl.text, breakMins);
      final rate = int.tryParse(_hourlyRateCtrl.text) ?? 0;
      _wageCtrl.text = (hours * rate).round().toString();
    }
    setState(() {});
  }

  Future<void> _save() async {
    final sync = ref.read(appSyncProvider);
    setState(() => _saving = true);

    final baseWage = int.tryParse(_wageCtrl.text) ?? 0;
    final overtime = int.tryParse(_overtimeCtrl.text) ?? 0;
    final totalWage = baseWage + overtime;
    final received = int.tryParse(_receivedCtrl.text) ?? 0;
    final breakMins = int.tryParse(_breakCtrl.text) ?? 60;
    final hours = WageCalculator.calculateHours(_startCtrl.text.trim(), _endCtrl.text.trim(), breakMins);
    final clientSyncId = 'manual_${DateTime.now().millisecondsSinceEpoch}';

    final noteText = overtime > 0
        ? '${_notesCtrl.text.trim()} (Includes ₹$overtime overtime/bonus)'.trim()
        : _notesCtrl.text.trim();

    final payload = {
      'client_sync_id': clientSyncId,
      'employer_id': _selectedEmployerId,
      'work_date': _dateCtrl.text.trim(),
      'start_time': _startCtrl.text.trim(),
      'end_time': _endCtrl.text.trim(),
      'break_duration': breakMins,
      'working_hours': hours,
      'wage_type': _wageType,
      'agreed_wage': totalWage,
      'amount_received': received,
      'notes': noteText,
    };

    try {
      if (isEdit) {
        await DioClient.instance.put('/work-entries/${widget.existing!['id']}', data: payload);
      } else if (!sync.isOnline) {
        await LocalDatabase.insertLocalWorkEntry(payload);
        await ref.read(appSyncProvider.notifier).refreshPending();
      } else {
        await DioClient.instance.post('/work-entries', data: payload);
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
    final lang = ref.watch(appSyncProvider).language;
    String t(String k) => Translations.get(lang, k);

    final baseWage = int.tryParse(_wageCtrl.text) ?? 0;
    final overtime = int.tryParse(_overtimeCtrl.text) ?? 0;
    final totalWage = baseWage + overtime;
    final received = int.tryParse(_receivedCtrl.text) ?? 0;
    final breakMins = int.tryParse(_breakCtrl.text) ?? 60;
    final hours = WageCalculator.calculateHours(_startCtrl.text, _endCtrl.text, breakMins);
    final pending = WageCalculator.calculatePending(totalWage, received);

    return Scaffold(
      appBar: AppBar(title: Text(isEdit ? t('editWorkEntry') : t('addWorkEntry'))),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          TextField(controller: _dateCtrl, decoration: const InputDecoration(labelText: 'Date (YYYY-MM-DD)', prefixIcon: Icon(Icons.calendar_today))),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: DropdownButtonFormField<String?>(
                  initialValue: _employers.any((e) => e['id'].toString() == _selectedEmployerId) ? _selectedEmployerId : null,
                  decoration: InputDecoration(labelText: t('employer')),
                  items: [
                    const DropdownMenuItem<String?>(value: null, child: Text('Self / Unspecified')),
                    ..._employers.map((emp) => DropdownMenuItem<String?>(value: emp['id'].toString(), child: Text(emp['name'].toString()))),
                  ],
                  onChanged: (v) => setState(() => _selectedEmployerId = v),
                ),
              ),
              const SizedBox(width: 8),
              IconButton.filledTonal(onPressed: _addEmployerDialog, icon: const Icon(Icons.person_add_alt_1)),
            ],
          ),
          const SizedBox(height: 14),
          Text(t('wageType'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: AppColors.textSecondary)),
          const SizedBox(height: 6),
          Wrap(
            spacing: 8,
            children: ['daily', 'hourly', 'piece', 'contract'].map((wt) {
              return ChoiceChip(
                label: Text(t(wt)),
                selected: _wageType == wt,
                selectedColor: AppColors.primaryLight,
                onSelected: (_) {
                  _wageType = wt;
                  _recalcHourlyWage();
                },
              );
            }).toList(),
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(child: TextField(controller: _startCtrl, onChanged: (_) => _recalcHourlyWage(), decoration: const InputDecoration(labelText: 'Start (HH:MM)'))),
              const SizedBox(width: 12),
              Expanded(child: TextField(controller: _endCtrl, onChanged: (_) => _recalcHourlyWage(), decoration: const InputDecoration(labelText: 'End (HH:MM)'))),
            ],
          ),
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(child: TextField(controller: _breakCtrl, keyboardType: TextInputType.number, onChanged: (_) => _recalcHourlyWage(), decoration: const InputDecoration(labelText: 'Break (mins)'))),
              const SizedBox(width: 12),
              Expanded(
                child: AppCard(
                  color: AppColors.primaryLight,
                  padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 14),
                  child: Text('Net: $hours hrs', style: const TextStyle(fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
                ),
              ),
            ],
          ),
          if (_wageType == 'hourly') ...[
            const SizedBox(height: 14),
            TextField(controller: _hourlyRateCtrl, keyboardType: TextInputType.number, onChanged: (_) => _recalcHourlyWage(), decoration: InputDecoration(labelText: t('hourlyRate'))),
          ],
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(child: TextField(controller: _wageCtrl, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: t('agreedWage')))),
              const SizedBox(width: 12),
              Expanded(child: TextField(controller: _overtimeCtrl, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: const InputDecoration(labelText: 'Overtime / Bonus (₹)'))),
            ],
          ),
          const SizedBox(height: 14),
          TextField(controller: _receivedCtrl, keyboardType: TextInputType.number, onChanged: (_) => setState(() {}), decoration: InputDecoration(labelText: t('amountReceived'))),
          const SizedBox(height: 14),
          AppCard(
            color: const Color(0xFFFFF8E1),
            borderColor: const Color(0xFFFFE082),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(t('pendingAmount'), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                const SizedBox(height: 2),
                Text('${Formatters.currency(pending)} (Total Agreed: ${Formatters.currency(totalWage)})', style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800, color: Color(0xFFE65100))),
              ],
            ),
          ),
          const SizedBox(height: 14),
          TextField(controller: _notesCtrl, decoration: const InputDecoration(labelText: 'Notes / Site Name (Optional)')),
          const SizedBox(height: 24),
          ElevatedButton(
            onPressed: _saving ? null : _save,
            child: _saving
                ? const SizedBox(width: 22, height: 22, child: CircularProgressIndicator(color: Colors.white, strokeWidth: 2))
                : Text(isEdit ? t('saveChanges') : t('saveWork')),
          ),
        ],
      ),
    );
  }
}

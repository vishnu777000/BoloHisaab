import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class SafetyScreen extends StatefulWidget {
  const SafetyScreen({super.key});

  @override
  State<SafetyScreen> createState() => _SafetyScreenState();
}

class _SafetyScreenState extends State<SafetyScreen> {
  List<Map<String, dynamic>> _incidents = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/safety/incidents');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['incidents'] as List<dynamic>? ?? []) : [];
      if (mounted) {
        setState(() {
          _incidents = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _triggerSOS() async {
    final locCtrl = TextEditingController();
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Send Emergency SOS?'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Important: This logs an urgent safety alert in BoloHisaab. In a medical or life-threatening emergency, always dial 112 directly.',
              style: TextStyle(fontSize: 12, color: AppColors.danger),
            ),
            const SizedBox(height: 10),
            TextField(controller: locCtrl, decoration: const InputDecoration(labelText: 'Your Site / Landmark (Optional)')),
          ],
        ),
        actions: [
          TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
          ElevatedButton(
            style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Send SOS'),
          ),
        ],
      ),
    );
    if (ok == true) {
      await DioClient.instance.post('/safety/incidents', data: {
        'incident_type': 'sos',
        'severity': 'critical',
        'location_note': locCtrl.text.trim(),
        'description': 'Worker triggered Emergency SOS alert.',
      });
      if (mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('SOS alert logged!')));
      _load();
    }
  }

  Future<void> _reportHazardDialog() async {
    final descCtrl = TextEditingController();
    final locCtrl = TextEditingController();
    String type = 'hazard';
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setS) => AlertDialog(
          title: const Text('Report Safety Issue'),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              DropdownButtonFormField<String>(
                initialValue: type,
                items: const [
                  DropdownMenuItem(value: 'hazard', child: Text('Site Hazard')),
                  DropdownMenuItem(value: 'injury', child: Text('Injury')),
                  DropdownMenuItem(value: 'near_miss', child: Text('Near Miss')),
                ],
                onChanged: (v) => setS(() => type = v ?? 'hazard'),
              ),
              const SizedBox(height: 10),
              TextField(controller: locCtrl, decoration: const InputDecoration(labelText: 'Location / Floor')),
              const SizedBox(height: 10),
              TextField(controller: descCtrl, decoration: const InputDecoration(labelText: 'Describe the issue')),
            ],
          ),
          actions: [
            TextButton(onPressed: () => Navigator.pop(ctx, false), child: const Text('Cancel')),
            ElevatedButton(onPressed: () => Navigator.pop(ctx, true), child: const Text('Submit')),
          ],
        ),
      ),
    );
    if (ok == true && descCtrl.text.trim().isNotEmpty) {
      await DioClient.instance.post('/safety/incidents', data: {
        'incident_type': type,
        'severity': type == 'injury' ? 'high' : 'medium',
        'location_note': locCtrl.text.trim(),
        'description': descCtrl.text.trim(),
      });
      _load();
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Safety & Welfare')),
      body: ListView(
        padding: const EdgeInsets.all(16),
        children: [
          AppCard(
            color: AppColors.dangerLight,
            borderColor: const Color(0xFFFFCDD2),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text('Emergency SOS', style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800, color: AppColors.danger)),
                const SizedBox(height: 4),
                const Text(
                  'Logs a critical safety alert with your site note. For immediate emergency services in India, dial 112.',
                  style: TextStyle(fontSize: 12, color: AppColors.textPrimary),
                ),
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  style: ElevatedButton.styleFrom(backgroundColor: AppColors.danger),
                  onPressed: _triggerSOS,
                  icon: const Icon(Icons.sos),
                  label: const Text('Trigger Emergency SOS'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          OutlinedButton.icon(
            onPressed: _reportHazardDialog,
            style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
            icon: const Icon(Icons.report_problem_outlined),
            label: const Text('Report Site Hazard or Injury'),
          ),
          const SizedBox(height: 20),
          const Text('Safety Incident History', style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          if (_loading)
            const Center(child: CircularProgressIndicator())
          else if (_incidents.isEmpty)
            const EmptyStateView(icon: Icons.health_and_safety_outlined, title: 'No incidents reported', subtitle: 'Your safety log is clear.')
          else
            ..._incidents.map((inc) => Padding(
                  padding: const EdgeInsets.only(bottom: 10),
                  child: AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(inc['incident_type'].toString().toUpperCase(), style: const TextStyle(fontWeight: FontWeight.w800)),
                            StatusBadge(label: inc['severity'].toString().toUpperCase(), variant: inc['severity'] == 'critical' ? 'disputed' : 'pending'),
                          ],
                        ),
                        const SizedBox(height: 4),
                        Text(inc['description'].toString(), style: const TextStyle(fontSize: 13)),
                        const SizedBox(height: 4),
                        Text('${inc['created_at']} • ${inc['location_note']}', style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                      ],
                    ),
                  ),
                )),
        ],
      ),
    );
  }
}

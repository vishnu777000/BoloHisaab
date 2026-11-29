import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class AcknowledgementsScreen extends StatefulWidget {
  const AcknowledgementsScreen({super.key});

  @override
  State<AcknowledgementsScreen> createState() => _AcknowledgementsScreenState();
}

class _AcknowledgementsScreenState extends State<AcknowledgementsScreen> {
  List<Map<String, dynamic>> _items = [];
  bool _loading = true;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await DioClient.instance.get('/acknowledgements');
      final raw = DioClient.unwrap(res);
      final list = raw is Map ? (raw['acknowledgements'] as List<dynamic>? ?? []) : [];
      if (!mounted) return;
      setState(() {
        _items = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _updateStatus(String id, String status) async {
    await DioClient.instance.put('/acknowledgements/$id', data: {'acknowledgement_status': status});
    _load();
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Acknowledgements')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _items.isEmpty
              ? const Padding(
                  padding: EdgeInsets.all(16),
                  child: EmptyStateView(
                    title: 'No acknowledgement requests',
                    subtitle: 'Open any work entry in your ledger to request employer acknowledgement.',
                  ),
                )
              : ListView.builder(
                  padding: const EdgeInsets.all(16),
                  itemCount: _items.length,
                  itemBuilder: (_, i) {
                    final item = _items[i];
                    final status = item['acknowledgement_status'].toString();
                    return Padding(
                      padding: const EdgeInsets.only(bottom: 12),
                      child: AppCard(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              mainAxisAlignment: MainAxisAlignment.spaceBetween,
                              children: [
                                Text(item['employer_name']?.toString() ?? 'Employer', style: const TextStyle(fontWeight: FontWeight.w800)),
                                StatusBadge(label: status, variant: status),
                              ],
                            ),
                            const SizedBox(height: 6),
                            Text('Created: ${Formatters.dateLong(item['created_at']?.toString())}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                            if (status == 'pending') ...[
                              const SizedBox(height: 12),
                              Row(
                                children: [
                                  Expanded(child: OutlinedButton(onPressed: () => _updateStatus(item['id'].toString(), 'confirmed'), child: const Text('Confirm'))),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: OutlinedButton(
                                      onPressed: () => _updateStatus(item['id'].toString(), 'disputed'),
                                      style: OutlinedButton.styleFrom(foregroundColor: AppColors.danger),
                                      child: const Text('Dispute'),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                    );
                  },
                ),
    );
  }
}

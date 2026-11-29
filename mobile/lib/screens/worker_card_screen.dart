import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class WorkerCardScreen extends StatefulWidget {
  const WorkerCardScreen({super.key});

  @override
  State<WorkerCardScreen> createState() => _WorkerCardScreenState();
}

class _WorkerCardScreenState extends State<WorkerCardScreen> {
  Map<String, dynamic>? _card;
  bool _loading = true;
  bool _exporting = false;

  @override
  void initState() {
    super.initState();
    DioClient.instance.get('/worker/digital-card').then((res) {
      if (mounted) {
        setState(() {
          _card = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
          _loading = false;
        });
      }
    }).catchError((_) {
      if (mounted) setState(() => _loading = false);
    });
  }

  Future<void> _copyStatement() async {
    setState(() => _exporting = true);
    try {
      final res = await DioClient.instance.get('/reports/wage-statement.csv');
      final csv = res.data.toString();
      await Clipboard.setData(ClipboardData(text: csv));
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Wage Statement (CSV) copied to clipboard!')),
        );
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _exporting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Digital Worker ID & Export')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : _card == null
              ? const Center(child: Text('Could not load digital card'))
              : ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    AppCard(
                      color: AppColors.primaryLight.withValues(alpha: 0.7),
                      borderColor: AppColors.primary,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              const Text('BOLOHISAAB WORKER ID', style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800, color: AppColors.primaryDeep)),
                              StatusBadge(label: _card!['worker_code'].toString().toUpperCase(), variant: 'confirmed'),
                            ],
                          ),
                          const SizedBox(height: 12),
                          Text(_card!['name'].toString(), style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
                          Text('${_card!['work_type']} • ${_card!['location']}', style: const TextStyle(color: AppColors.textSecondary)),
                          const Divider(height: 24),
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              _stat('Default Wage', Formatters.currency(_card!['daily_wage'] as num?)),
                              _stat('Total Days', '${_card!['total_days']}'),
                              _stat('Verified Days', '${_card!['verified_days']}'),
                            ],
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: 16),
                    ElevatedButton.icon(
                      onPressed: _exporting ? null : _copyStatement,
                      icon: const Icon(Icons.download_outlined),
                      label: Text(_exporting ? 'Generating...' : 'Copy Wage Statement (CSV)'),
                    ),
                    const SizedBox(height: 10),
                    OutlinedButton.icon(
                      onPressed: () async {
                        final text = 'BoloHisaab Worker ID: ${_card!['worker_code']}\nName: ${_card!['name']}\nSkill: ${_card!['work_type']}\nVerified Days: ${_card!['verified_days']}';
                        await Clipboard.setData(ClipboardData(text: text));
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Worker profile summary copied!')));
                        }
                      },
                      style: OutlinedButton.styleFrom(minimumSize: const Size(double.infinity, 48)),
                      icon: const Icon(Icons.share_outlined),
                      label: const Text('Share Digital Profile'),
                    ),
                  ],
                ),
    );
  }

  Widget _stat(String label, String val) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(label, style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
        Text(val, style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
      ],
    );
  }
}

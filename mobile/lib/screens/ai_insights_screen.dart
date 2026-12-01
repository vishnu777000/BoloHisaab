import 'package:flutter/material.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/theme.dart';
import '../widgets/common_widgets.dart';

class AIInsightsScreen extends StatefulWidget {
  const AIInsightsScreen({super.key});

  @override
  State<AIInsightsScreen> createState() => _AIInsightsScreenState();
}

class _AIInsightsScreenState extends State<AIInsightsScreen> {
  final _qCtrl = TextEditingController();
  final _docCtrl = TextEditingController();
  String? _answer;
  Map<String, dynamic>? _forecast;
  List<Map<String, dynamic>> _anomalies = [];
  Map<String, dynamic>? _lastDoc;
  bool _loading = true;
  bool _asking = false;
  bool _extracting = false;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _qCtrl.dispose();
    _docCtrl.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    try {
      final res = await Future.wait([
        DioClient.instance.get('/v1/ai/forecast'),
        DioClient.instance.get('/v1/ai/anomalies'),
      ]);
      final fData = DioClient.unwrap(res[0]);
      final aData = DioClient.unwrap(res[1]);
      if (mounted) {
        setState(() {
          _forecast = fData is Map ? Map<String, dynamic>.from(fData) : null;
          _anomalies = aData is Map && aData['anomalies'] is List
              ? (aData['anomalies'] as List).map((e) => Map<String, dynamic>.from(e as Map)).toList()
              : [];
          _loading = false;
        });
      }
    } catch (_) {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _ask([String? preset]) async {
    final q = (preset ?? _qCtrl.text).trim();
    if (q.isEmpty || _asking) return;
    if (preset != null) _qCtrl.text = preset;
    setState(() => _asking = true);
    try {
      final res = await DioClient.instance.post('/v1/ai/assistant', data: {'question': q});
      final data = DioClient.unwrap(res);
      if (mounted) {
        setState(() {
          _answer = data is Map ? data['answer']?.toString() : null;
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _asking = false);
    }
  }

  Future<void> _extractDoc() async {
    final raw = _docCtrl.text.trim();
    if (raw.isEmpty || _extracting) return;
    setState(() => _extracting = true);
    try {
      final res = await DioClient.instance.post('/v1/ai/documents', data: {'raw_text': raw});
      final data = DioClient.unwrap(res);
      if (mounted) {
        setState(() {
          _lastDoc = data is Map ? Map<String, dynamic>.from(data) : null;
        });
      }
    } catch (e) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(DioClient.extractError(e)), backgroundColor: AppColors.danger),
        );
      }
    } finally {
      if (mounted) setState(() => _extracting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('AI Wage Insights & Assistant')),
      body: _loading
          ? const Center(child: CircularProgressIndicator())
          : RefreshIndicator(
              onRefresh: _load,
              child: ListView(
                padding: const EdgeInsets.all(16),
                children: [
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Ask About Your Wages', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                        const SizedBox(height: 8),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: [
                            ActionChip(label: const Text('How much is pending?'), onPressed: () => _ask('How much is pending?')),
                            ActionChip(label: const Text('Compare this month'), onPressed: () => _ask('Compare this month with last month')),
                            ActionChip(label: const Text('Last payment?'), onPressed: () => _ask('Show my last payment')),
                          ],
                        ),
                        const SizedBox(height: 10),
                        Row(
                          children: [
                            Expanded(
                              child: TextField(
                                controller: _qCtrl,
                                decoration: const InputDecoration(hintText: 'Ask a question about your earnings...'),
                                onSubmitted: (_) => _ask(),
                              ),
                            ),
                            const SizedBox(width: 8),
                            FilledButton(
                              onPressed: _asking ? null : () => _ask(),
                              child: Text(_asking ? '...' : 'Ask'),
                            ),
                          ],
                        ),
                        if (_answer != null) ...[
                          const SizedBox(height: 10),
                          Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(12),
                            decoration: BoxDecoration(
                              color: AppColors.primaryLight,
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Text(_answer!, style: const TextStyle(fontWeight: FontWeight.w600)),
                          ),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            const Text('Earnings Forecast', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                            const StatusBadge(label: 'ESTIMATE', variant: 'pending'),
                          ],
                        ),
                        const SizedBox(height: 8),
                        if (_forecast != null) ...[
                          Text(
                            'Next 7 Days: ${Formatters.currency(_forecast!['estimated_next_7_days'] as num?)}  •  Next 30 Days: ${Formatters.currency(_forecast!['estimated_next_30_days'] as num?)}',
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14, color: AppColors.primaryDark),
                          ),
                          const SizedBox(height: 4),
                          Text(_forecast!['label']?.toString() ?? '', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text('Record Review Alerts (${_anomalies.length})', style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                        const SizedBox(height: 8),
                        if (_anomalies.isEmpty)
                          const Text('No duplicate entries or unusual hours detected in the last 90 days.', style: TextStyle(color: AppColors.textSecondary))
                        else
                          ..._anomalies.map((a) => Padding(
                                padding: const EdgeInsets.only(bottom: 8),
                                child: Text('• ${a['description']}', style: const TextStyle(fontSize: 13)),
                              )),
                      ],
                    ),
                  ),
                  const SizedBox(height: 14),
                  AppCard(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text('Document & Receipt Reader', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16)),
                        const SizedBox(height: 6),
                        TextField(
                          controller: _docCtrl,
                          maxLines: 3,
                          decoration: const InputDecoration(hintText: 'Paste receipt or wage slip text (e.g. Employer: ABC, Date: 2026-12-01, Paid: Rs. 1200)'),
                        ),
                        const SizedBox(height: 8),
                        FilledButton.icon(
                          onPressed: _extracting ? null : _extractDoc,
                          icon: const Icon(Icons.document_scanner_outlined),
                          label: Text(_extracting ? 'Extracting...' : 'Extract Details for Review'),
                        ),
                        if (_lastDoc != null) ...[
                          const SizedBox(height: 10),
                          Text(
                            'Type: ${_lastDoc!['doc_type']} | Date: ${_lastDoc!['extracted_date']} | Amount: ${Formatters.currency(_lastDoc!['extracted_amount'] as num?)} | Employer: ${_lastDoc!['employer_name']}',
                            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
                          ),
                          Text(_lastDoc!['confidence_note']?.toString() ?? '', style: const TextStyle(fontSize: 11, color: AppColors.textSecondary)),
                        ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}

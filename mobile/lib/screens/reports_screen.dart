import 'package:fl_chart/fl_chart.dart';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:intl/intl.dart';
import '../core/api/dio_client.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../widgets/common_widgets.dart';

class ReportsScreen extends ConsumerStatefulWidget {
  const ReportsScreen({super.key});

  @override
  ConsumerState<ReportsScreen> createState() => _ReportsScreenState();
}

class _ReportsScreenState extends ConsumerState<ReportsScreen> {
  final FlutterTts _tts = FlutterTts();
  String _period = 'monthly';
  DateTime _refDate = DateTime.now();
  Map<String, dynamic>? _data;
  List<Map<String, dynamic>> _chart = [];
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _tts.stop();
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final yyyy = _refDate.year;
      final mm = _refDate.month.toString().padLeft(2, '0');
      final dd = _refDate.day.toString().padLeft(2, '0');

      final mainRes = _period == 'weekly'
          ? await DioClient.instance.get('/analytics/weekly', queryParameters: {'date': '$yyyy-$mm-$dd'})
          : await DioClient.instance.get('/analytics/monthly', queryParameters: {'month': '$yyyy-$mm'});

      dynamic rawChart = {'data': []};
      try {
        final chartRes = await DioClient.instance.get('/analytics/earnings-chart', queryParameters: {'period': _period});
        rawChart = DioClient.unwrap(chartRes);
      } catch (_) {}

      if (!mounted) return;
      final sum = Map<String, dynamic>.from(DioClient.unwrap(mainRes) as Map);
      final list = rawChart is Map ? (rawChart['data'] as List<dynamic>? ?? []) : [];

      setState(() {
        _data = sum;
        _chart = list.map((e) => Map<String, dynamic>.from(e as Map)).toList();
        _loading = false;
      });
    } catch (e) {
      if (!mounted) return;
      setState(() {
        _error = DioClient.extractError(e);
        _loading = false;
      });
    }
  }

  void _shift(int dir) {
    setState(() {
      _refDate = _period == 'weekly'
          ? _refDate.add(Duration(days: dir * 7))
          : DateTime(_refDate.year, _refDate.month + dir, 1);
    });
    _load();
  }

  Future<void> _speakSummary(num days, num earnings, num received, num pending) async {
    final lang = ref.read(appSyncProvider).language;
    final locale = lang == 'te' ? 'te-IN' : lang == 'hi' ? 'hi-IN' : 'en-IN';
    await _tts.setLanguage(locale);
    await _tts.speak(
      'You worked $days days. Total agreed earnings were ${earnings.round()} rupees. You received ${received.round()} rupees, and ${pending.round()} rupees remains pending.',
    );
  }

  @override
  Widget build(BuildContext context) {
    final earned = (_data?['total_agreed_earnings'] ?? 0) as num;
    final received = (_data?['total_payments_received'] ?? 0) as num;
    final pending = (_data?['total_pending'] ?? (earned - received).clamp(0, earned)) as num;
    final days = (_data?['working_days'] ?? 0) as num;
    final hours = (_data?['total_hours'] ?? 0) as num;

    final label = _period == 'monthly'
        ? DateFormat('MMMM yyyy').format(_refDate)
        : (_data?['week_label']?.toString() ?? 'Week of ${DateFormat('d MMM').format(_refDate)}');

    final lang = ref.watch(appSyncProvider).language;
    String t(String k) => Translations.get(lang, k);
    final avgDaily = days > 0 ? (earned / days).round() : 0;

    return Scaffold(
      appBar: AppBar(
        title: Text(t('insights')),
        actions: [
          IconButton(
            icon: const Icon(Icons.volume_up_outlined, color: AppColors.primaryDark),
            onPressed: () => _speakSummary(days, earned, received, pending),
            tooltip: 'Listen to summary',
          ),
        ],
      ),
      body: RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          padding: const EdgeInsets.all(16),
          children: [
            Container(
              padding: const EdgeInsets.all(4),
              decoration: BoxDecoration(color: Colors.grey.shade200, borderRadius: BorderRadius.circular(24)),
              child: Row(
                children: [_tab(t('weekly'), 'weekly'), _tab(t('monthly'), 'monthly')],
              ),
            ),
            const SizedBox(height: 12),
            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                IconButton(onPressed: () => _shift(-1), icon: const Icon(Icons.chevron_left)),
                Text(label, style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 15)),
                IconButton(onPressed: () => _shift(1), icon: const Icon(Icons.chevron_right)),
              ],
            ),
            const SizedBox(height: 8),
            if (_loading)
              const Padding(padding: EdgeInsets.all(40), child: Center(child: CircularProgressIndicator()))
            else if (_error != null)
              ErrorView(message: _error!, onRetry: _load)
            else ...[
              AppCard(
                child: Column(
                  children: [
                    Text("This ${_period == 'weekly' ? "Week's" : "Month's"} Summary", style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                    const SizedBox(height: 6),
                    Text(Formatters.currency(earned), style: const TextStyle(fontSize: 30, fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                    Text(t('totalEarnings'), style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                    const Divider(height: 24),
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            children: [
                              Text(Formatters.currency(received), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.primaryDark)),
                              Text(t('received'), style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                            ],
                          ),
                        ),
                        Expanded(
                          child: Column(
                            children: [
                              Text(Formatters.currency(pending), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: Color(0xFFE65100))),
                              Text(t('pending'), style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                            ],
                          ),
                        ),
                        Expanded(
                          child: Column(
                            children: [
                              Text(Formatters.currency(avgDaily), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800, color: AppColors.textPrimary)),
                              Text(t('avgDaily'), style: const TextStyle(fontSize: 11, color: AppColors.textMuted)),
                            ],
                          ),
                        ),
                      ],
                    ),
                    const Divider(height: 24),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                      children: [
                        Row(children: [const Icon(Icons.calendar_today, size: 16, color: AppColors.primaryDark), const SizedBox(width: 6), Text('$days ${t('workingDays')}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))]),
                        Row(children: [const Icon(Icons.access_time, size: 16, color: AppColors.primaryDark), const SizedBox(width: 6), Text('$hours h ${t('totalHours')}', style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13))]),
                      ],
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 14),
              AppCard(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(t('dailyEarnings'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                    const SizedBox(height: 14),
                    SizedBox(
                      height: 180,
                      child: _chart.isEmpty
                          ? const Center(child: Text('No chart data', style: TextStyle(color: AppColors.textMuted)))
                          : BarChart(
                              BarChartData(
                                borderData: FlBorderData(show: false),
                                gridData: const FlGridData(drawVerticalLine: false),
                                titlesData: FlTitlesData(
                                  topTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                                  rightTitles: const AxisTitles(sideTitles: SideTitles(showTitles: false)),
                                  bottomTitles: AxisTitles(
                                    sideTitles: SideTitles(
                                      showTitles: true,
                                      getTitlesWidget: (val, _) {
                                        final idx = val.toInt();
                                        if (idx < 0 || idx >= _chart.length) return const SizedBox.shrink();
                                        final lbl = (_chart[idx]['label'] ?? '').toString();
                                        return Padding(padding: const EdgeInsets.only(top: 4), child: Text(lbl.length > 5 ? lbl.substring(0, 5) : lbl, style: const TextStyle(fontSize: 10)));
                                      },
                                    ),
                                  ),
                                ),
                                barGroups: _chart.asMap().entries.map((entry) {
                                  final y = ((entry.value['earnings'] ?? 0) as num).toDouble();
                                  return BarChartGroupData(
                                    x: entry.key,
                                    barRods: [BarChartRodData(toY: y, color: AppColors.primary, width: 14, borderRadius: const BorderRadius.vertical(top: Radius.circular(5)))],
                                  );
                                }).toList(),
                              ),
                            ),
                    ),
                  ],
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _tab(String label, String val) {
    final active = _period == val;
    return Expanded(
      child: GestureDetector(
        onTap: () {
          setState(() => _period = val);
          _load();
        },
        child: Container(
          padding: const EdgeInsets.symmetric(vertical: 9),
          decoration: BoxDecoration(color: active ? AppColors.primaryDark : Colors.transparent, borderRadius: BorderRadius.circular(20)),
          child: Text(label, textAlign: TextAlign.center, style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700, color: active ? Colors.white : AppColors.textSecondary)),
        ),
      ),
    );
  }
}

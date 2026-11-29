import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../core/api/dio_client.dart';
import '../core/constants.dart';
import '../core/formatters.dart';
import '../core/services/sync_provider.dart';
import '../core/theme.dart';
import '../core/translations.dart';
import '../features/auth/providers/auth_provider.dart';
import '../widgets/common_widgets.dart';
import 'contractor_dashboard_screen.dart';

class HomeScreen extends ConsumerStatefulWidget {
  const HomeScreen({super.key});

  @override
  ConsumerState<HomeScreen> createState() => _HomeScreenState();
}

class _HomeScreenState extends ConsumerState<HomeScreen> {
  Map<String, dynamic>? _summary;
  List<dynamic> _entries = [];
  List<dynamic> _payments = [];
  int _unreadCount = 0;
  bool _loading = true;
  String? _error;

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    final prefs = await SharedPreferences.getInstance();
    try {
      final results = await Future.wait([
        DioClient.instance.get('/analytics/summary'),
        DioClient.instance.get('/work-entries'),
        DioClient.instance.get('/payments'),
      ]);
      dynamic notif = {'unread_count': 0};
      try {
        final notifRes = await DioClient.instance.get('/notifications');
        notif = DioClient.unwrap(notifRes);
      } catch (_) {}

      if (!mounted) return;
      final sum = Map<String, dynamic>.from(DioClient.unwrap(results[0]) as Map);
      final ent = DioClient.unwrap(results[1]);
      final pay = DioClient.unwrap(results[2]);
      final entList = ent is Map ? (ent['entries'] as List<dynamic>? ?? []) : [];
      final payList = pay is Map ? (pay['payments'] as List<dynamic>? ?? []) : [];

      await prefs.setString('bh_cached_summary', jsonEncode(sum));
      await prefs.setString('bh_cached_ledger', jsonEncode(entList));

      setState(() {
        _summary = sum;
        _entries = entList;
        _payments = payList;
        _unreadCount = (notif is Map ? (notif['unread_count'] as num?)?.toInt() : 0) ?? 0;
        _loading = false;
      });
    } catch (e) {
      final cachedSum = prefs.getString('bh_cached_summary');
      final cachedEnt = prefs.getString('bh_cached_ledger');
      if (cachedSum != null && mounted) {
        setState(() {
          _summary = jsonDecode(cachedSum) as Map<String, dynamic>;
          _entries = cachedEnt != null ? (jsonDecode(cachedEnt) as List<dynamic>) : [];
          _loading = false;
        });
      } else if (mounted) {
        setState(() {
          _error = DioClient.extractError(e);
          _loading = false;
        });
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    final auth = ref.watch(authProvider);
    final role = auth.user?['role']?.toString() ?? 'worker';
    if (role == 'contractor') {
      return const ContractorDashboardScreen();
    }

    final sync = ref.watch(appSyncProvider);
    final userName = auth.user?['name']?.toString() ?? 'Worker';
    final langLabel = AppConstants.languageNative(sync.language);
    String t(String k) => Translations.get(sync.language, k);

    return Scaffold(
      body: SafeArea(
        child: RefreshIndicator(
          onRefresh: _loadData,
          color: AppColors.primary,
          child: ListView(
            padding: const EdgeInsets.all(16),
            children: [
              Row(
                children: [
                  Container(
                    width: 34,
                    height: 34,
                    decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(8)),
                    child: const Icon(Icons.engineering, color: AppColors.primaryDark, size: 20),
                  ),
                  const SizedBox(width: 8),
                  Text(t('appTitle'), style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800, color: AppColors.primaryDeep)),
                  const Spacer(),
                  if (!sync.isOnline || sync.pendingCount > 0)
                    GestureDetector(
                      onTap: () => ref.read(appSyncProvider.notifier).syncNow(),
                      child: Container(
                        margin: const EdgeInsets.only(right: 6),
                        padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                        decoration: BoxDecoration(color: const Color(0xFFFFF8E1), borderRadius: BorderRadius.circular(16)),
                        child: Text(
                          !sync.isOnline ? 'Saved locally (${sync.pendingCount})' : 'Syncing (${sync.pendingCount})',
                          style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: Color(0xFFB26A00)),
                        ),
                      ),
                    ),
                  InkWell(
                    onTap: () => context.push('/language?settings=1'),
                    borderRadius: BorderRadius.circular(20),
                    child: Container(
                      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 5),
                      decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(20)),
                      child: Text(langLabel, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
                    ),
                  ),
                  const SizedBox(width: 4),
                  IconButton(
                    onPressed: () async {
                      await context.push('/notifications');
                      _loadData();
                    },
                    icon: Stack(
                      children: [
                        const Icon(Icons.notifications_none_rounded),
                        if (_unreadCount > 0)
                          const Positioned(right: 0, top: 0, child: CircleAvatar(radius: 4, backgroundColor: AppColors.danger)),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 12),
              Text('${t('namaste')}, $userName 👋', style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w800)),
              Text(t('workSummary'), style: const TextStyle(fontSize: 13, color: AppColors.textSecondary)),
              const SizedBox(height: 16),
              if (_loading)
                const Padding(padding: EdgeInsets.symmetric(vertical: 48), child: Center(child: CircularProgressIndicator(color: AppColors.primary)))
              else if (_error != null)
                ErrorView(message: _error!, onRetry: _loadData)
              else ...[
                _buildSummaryGrid(t),
                const SizedBox(height: 12),
                _buildWeekCard(),
                const SizedBox(height: 18),
                _buildVoiceButton(t),
                const SizedBox(height: 16),
                _buildQuickActions(t),
                const SizedBox(height: 20),
                _buildRecentWork(t),
                if (_payments.isNotEmpty) ...[
                  const SizedBox(height: 20),
                  _buildRecentPayments(),
                ],
              ],
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildSummaryGrid(String Function(String) t) {
    final earned = (_summary?['total_earnings'] as num?) ?? 0;
    final received = (_summary?['total_received'] as num?) ?? 0;
    final pending = (_summary?['pending_amount'] as num?) ?? 0;
    final days = (_summary?['total_work_days'] as num?) ?? 0;

    return GridView.count(
      crossAxisCount: 2,
      shrinkWrap: true,
      physics: const NeverScrollableScrollPhysics(),
      mainAxisSpacing: 12,
      crossAxisSpacing: 12,
      childAspectRatio: 1.45,
      children: [
        _statCard(Icons.account_balance_wallet_outlined, Formatters.currency(earned), t('totalEarnings'), AppColors.primaryDark, AppColors.primaryLight),
        _statCard(Icons.download_rounded, Formatters.currency(received), t('received'), AppColors.primaryDark, AppColors.primaryLight),
        _statCard(Icons.hourglass_bottom_rounded, Formatters.currency(pending), t('pending'), const Color(0xFFE65100), const Color(0xFFFFF3E0)),
        _statCard(Icons.calendar_today_outlined, '$days', t('workingDays'), AppColors.primaryDark, AppColors.primaryLight),
      ],
    );
  }

  Widget _statCard(IconData icon, String value, String label, Color fg, Color bg) {
    return AppCard(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Container(
            width: 32,
            height: 32,
            decoration: BoxDecoration(color: bg, borderRadius: BorderRadius.circular(8)),
            child: Icon(icon, size: 18, color: fg),
          ),
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(value, style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800, color: fg == const Color(0xFFE65100) ? fg : AppColors.textPrimary)),
              Text(label, style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
            ],
          ),
        ],
      ),
    );
  }

  Widget _buildWeekCard() {
    final weekEarned = (_summary?['this_week']?['earnings'] as num?) ?? 0;
    final monthEarned = (_summary?['this_month']?['earnings'] as num?) ?? 0;
    final monthDays = (_summary?['this_month']?['work_days'] as num?) ?? 0;

    return AppCard(
      color: AppColors.primaryLight.withValues(alpha: 0.7),
      borderColor: const Color(0xFFC8E6C9),
      padding: const EdgeInsets.all(14),
      onTap: () => context.go('/insights'),
      child: Row(
        children: [
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(color: Colors.white, borderRadius: BorderRadius.circular(10)),
            child: const Icon(Icons.calendar_month, color: AppColors.primaryDark),
          ),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text('This Week: ${Formatters.currency(weekEarned)}', style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w800)),
                Text('This Month: ${Formatters.currency(monthEarned)} ($monthDays days)', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
              ],
            ),
          ),
          const Icon(Icons.chevron_right, color: AppColors.textMuted),
        ],
      ),
    );
  }

  Widget _buildVoiceButton(String Function(String) t) {
    return Column(
      children: [
        GestureDetector(
          onTap: () => context.go('/voice'),
          child: Container(
            width: 68,
            height: 68,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              gradient: const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [AppColors.primary, AppColors.primaryDark]),
              boxShadow: [BoxShadow(color: AppColors.primary.withValues(alpha: 0.35), blurRadius: 16, offset: const Offset(0, 6))],
            ),
            child: const Icon(Icons.mic, color: Colors.white, size: 32),
          ),
        ),
        const SizedBox(height: 8),
        Text(t('recordWorkSpeak'), style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
      ],
    );
  }

  Widget _buildQuickActions(String Function(String) t) {
    final actions = [
      (t('addWork'), Icons.add_circle_outline, AppColors.primaryLight, AppColors.primaryDark, () async {
        await context.push('/work/add');
        _loadData();
      }),
      (t('payments'), Icons.account_balance_wallet_outlined, const Color(0xFFE0F2F1), const Color(0xFF00695C), () async {
        await context.push('/payments');
        _loadData();
      }),
      (t('advance'), Icons.monetization_on_outlined, const Color(0xFFFFF8E1), const Color(0xFFB26A00), () async {
        await context.push('/advances');
        _loadData();
      }),
      (t('ledger'), Icons.menu_book_outlined, const Color(0xFFE3F2FD), const Color(0xFF1565C0), () => context.go('/ledger')),
    ];

    return Row(
      children: actions.map((a) {
        return Expanded(
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 4),
            child: AppCard(
              padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 4),
              onTap: a.$5,
              child: Column(
                children: [
                  CircleAvatar(radius: 18, backgroundColor: a.$3, child: Icon(a.$2, size: 18, color: a.$4)),
                  const SizedBox(height: 6),
                  Text(a.$1, textAlign: TextAlign.center, style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600)),
                ],
              ),
            ),
          ),
        );
      }).toList(),
    );
  }

  Widget _buildRecentWork(String Function(String) t) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Text(t('recentWork'), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            GestureDetector(
              onTap: () => context.go('/ledger'),
              child: Text(t('viewAll'), style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
            ),
          ],
        ),
        const SizedBox(height: 10),
        if (_entries.isEmpty)
          EmptyStateView(
            title: 'No work recorded yet',
            subtitle: 'Tap the microphone button above to record your work by voice.',
            actionLabel: 'Record Work',
            onAction: () => context.go('/voice'),
          )
        else
          ..._entries.take(4).map((e) {
            final entry = Map<String, dynamic>.from(e as Map);
            final agreed = (entry['agreed_wage'] as num?) ?? 0;
            final pending = (entry['pending_amount'] as num?) ?? 0;
            final isPaid = pending == 0 || entry['status'] == 'paid';

            return Padding(
              padding: const EdgeInsets.only(bottom: 10),
              child: AppCard(
                padding: const EdgeInsets.all(14),
                onTap: () async {
                  await context.push('/ledger/${entry['id']}');
                  _loadData();
                },
                child: Row(
                  children: [
                    Container(
                      width: 40,
                      height: 40,
                      decoration: BoxDecoration(color: AppColors.primaryLight, borderRadius: BorderRadius.circular(10)),
                      child: const Icon(Icons.calendar_today, size: 18, color: AppColors.primaryDark),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(Formatters.dateShort(entry['work_date']?.toString()), style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14)),
                          Text('${Formatters.timeRange(entry['start_time']?.toString(), entry['end_time']?.toString())} (${entry['working_hours'] ?? 8} h)',
                              style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                        ],
                      ),
                    ),
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        Text(Formatters.currency(agreed), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15)),
                        Text(
                          isPaid ? '✓ Paid' : '${Formatters.currency(pending)} pending',
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700, color: isPaid ? AppColors.primaryDark : const Color(0xFFE65100)),
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            );
          }),
      ],
    );
  }

  Widget _buildRecentPayments() {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            const Text('Recent Payments', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
            GestureDetector(
              onTap: () => context.push('/payments'),
              child: const Text('View All', style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: AppColors.primaryDark)),
            ),
          ],
        ),
        const SizedBox(height: 10),
        ..._payments.take(2).map((p) {
          final pay = Map<String, dynamic>.from(p as Map);
          return Padding(
            padding: const EdgeInsets.only(bottom: 8),
            child: AppCard(
              padding: const EdgeInsets.all(12),
              onTap: () => context.push('/payments/${pay['id']}'),
              child: Row(
                children: [
                  const CircleAvatar(radius: 18, backgroundColor: AppColors.primaryLight, child: Icon(Icons.account_balance_wallet, size: 18, color: AppColors.primaryDark)),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(Formatters.currency(pay['amount'] as num?), style: const TextStyle(fontWeight: FontWeight.w800)),
                        Text('Received on ${Formatters.dateLong(pay['payment_date']?.toString())}', style: const TextStyle(fontSize: 12, color: AppColors.textSecondary)),
                      ],
                    ),
                  ),
                  StatusBadge(
                    label: pay['verification_status'] == 'employer_confirmed' ? 'Confirmed' : 'Worker Reported',
                    variant: pay['verification_status'] == 'employer_confirmed' ? 'confirmed' : 'pending',
                  ),
                ],
              ),
            ),
          );
        }),
      ],
    );
  }
}

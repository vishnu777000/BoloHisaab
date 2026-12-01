import 'dart:async';
import 'dart:convert';
import 'package:connectivity_plus/connectivity_plus.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../api/dio_client.dart';
import '../database/local_db.dart';

class AppSyncState {
  final String language;
  final bool isOnline;
  final int pendingCount;
  final bool isSyncing;

  const AppSyncState({
    this.language = 'te',
    this.isOnline = true,
    this.pendingCount = 0,
    this.isSyncing = false,
  });

  AppSyncState copyWith({
    String? language,
    bool? isOnline,
    int? pendingCount,
    bool? isSyncing,
  }) {
    return AppSyncState(
      language: language ?? this.language,
      isOnline: isOnline ?? this.isOnline,
      pendingCount: pendingCount ?? this.pendingCount,
      isSyncing: isSyncing ?? this.isSyncing,
    );
  }
}

class AppSyncNotifier extends StateNotifier<AppSyncState> {
  StreamSubscription<List<ConnectivityResult>>? _sub;

  AppSyncNotifier() : super(const AppSyncState()) {
    _init();
  }

  Future<void> _init() async {
    final prefs = await SharedPreferences.getInstance();
    final lang = prefs.getString('bh_language') ?? 'te';
    final results = await Connectivity().checkConnectivity();
    final online = !results.contains(ConnectivityResult.none);
    int pending = 0;
    try {
      pending = await LocalDatabase.pendingCount();
    } catch (_) {}

    state = state.copyWith(language: lang, isOnline: online, pendingCount: pending);

    _sub = Connectivity().onConnectivityChanged.listen((res) {
      final isOn = !res.contains(ConnectivityResult.none);
      if (isOn != state.isOnline) {
        state = state.copyWith(isOnline: isOn);
        if (isOn) syncNow();
      }
    });
  }

  Future<void> setLanguage(String lang) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('bh_language', lang);
    state = state.copyWith(language: lang);
  }

  Future<void> refreshPending() async {
    try {
      final cnt = await LocalDatabase.pendingCount();
      state = state.copyWith(pendingCount: cnt);
    } catch (_) {}
  }

  Future<void> syncNow() async {
    if (!state.isOnline || state.isSyncing) return;
    state = state.copyWith(isSyncing: true);
    try {
      final queue = await LocalDatabase.getPendingQueue();
      for (final item in queue) {
        final id = item['id'].toString();
        final type = item['entity_type'].toString();
        final payload = jsonDecode(item['payload'].toString()) as Map<String, dynamic>;
        try {
          if (type == 'CREATE_WORK_ENTRY') {
            await DioClient.instance.post('/work-entries', data: payload);
          } else if (type == 'CREATE_PAYMENT') {
            await DioClient.instance.post('/payments', data: payload);
          } else if (type == 'CHECK_IN') {
            await DioClient.instance.post('/v1/attendance/check-in', data: payload);
          } else if (type == 'CHECK_OUT') {
            await DioClient.instance.post('/v1/attendance/check-out', data: payload);
          }
          await LocalDatabase.markSynced(id);
        } catch (e) {
          await LocalDatabase.markNeedsAttention(id, DioClient.extractError(e));
        }
      }
    } catch (_) {
    } finally {
      int cnt = 0;
      try {
        cnt = await LocalDatabase.pendingCount();
      } catch (_) {}
      state = state.copyWith(isSyncing: false, pendingCount: cnt);
    }
  }

  Future<void> retryItem(String id) async {
    await LocalDatabase.resetForRetry(id);
    await syncNow();
  }

  Future<void> discardItem(String id) async {
    await LocalDatabase.discardItem(id);
    await refreshPending();
  }

  @override
  void dispose() {
    _sub?.cancel();
    super.dispose();
  }
}

final appSyncProvider = StateNotifierProvider<AppSyncNotifier, AppSyncState>((ref) {
  return AppSyncNotifier();
});

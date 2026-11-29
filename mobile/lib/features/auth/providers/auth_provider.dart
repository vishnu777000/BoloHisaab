import 'package:dio/dio.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import '../../../core/api/dio_client.dart';
import '../data/auth_repository.dart';

class AuthState {
  final bool isLoading;
  final bool isAuthenticated;
  final Map<String, dynamic>? user;

  const AuthState({
    this.isLoading = true,
    this.isAuthenticated = false,
    this.user,
  });

  AuthState copyWith({
    bool? isLoading,
    bool? isAuthenticated,
    Map<String, dynamic>? user,
  }) {
    return AuthState(
      isLoading: isLoading ?? this.isLoading,
      isAuthenticated: isAuthenticated ?? this.isAuthenticated,
      user: user ?? this.user,
    );
  }
}

class AuthNotifier extends StateNotifier<AuthState> {
  final AuthRepository _repo;

  AuthNotifier(this._repo) : super(const AuthState()) {
    _init();
  }

  Future<void> _init() async {
    final (token, user) = await _repo.loadSavedSession();
    final hasToken = token != null && token.isNotEmpty;
    state = AuthState(
      isLoading: false,
      isAuthenticated: hasToken,
      user: user,
    );
    if (hasToken) {
      try {
        final freshUser = await _repo.fetchMe();
        state = state.copyWith(user: freshUser);
      } catch (e) {
        if (e is DioException && e.error is ApiError && (e.error as ApiError).statusCode == 401) {
          await logout();
        }
      }
    }
  }

  Future<void> login(String phone, String password) async {
    final data = await _repo.login(phone, password);
    state = AuthState(
      isLoading: false,
      isAuthenticated: true,
      user: Map<String, dynamic>.from(data['user'] as Map),
    );
  }

  Future<void> signInWithGoogle() async {
    final data = await _repo.signInWithGoogle();
    state = AuthState(
      isLoading: false,
      isAuthenticated: true,
      user: Map<String, dynamic>.from(data['user'] as Map),
    );
  }

  Future<void> register(Map<String, dynamic> payload) async {
    final data = await _repo.register(payload);
    state = AuthState(
      isLoading: false,
      isAuthenticated: true,
      user: Map<String, dynamic>.from(data['user'] as Map),
    );
  }

  Future<void> demoLogin() async {
    final data = await _repo.demoLogin();
    state = AuthState(
      isLoading: false,
      isAuthenticated: true,
      user: Map<String, dynamic>.from(data['user'] as Map),
    );
  }

  Future<void> updateProfile(Map<String, dynamic> payload) async {
    final updated = await _repo.updateProfile(payload);
    state = state.copyWith(user: updated);
  }

  Future<void> logout() async {
    await _repo.logout();
    state = const AuthState(isLoading: false, isAuthenticated: false, user: null);
  }
}

final authRepositoryProvider = Provider((ref) => AuthRepository());

final authProvider = StateNotifierProvider<AuthNotifier, AuthState>((ref) {
  return AuthNotifier(ref.read(authRepositoryProvider));
});

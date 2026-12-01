import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:google_sign_in/google_sign_in.dart';
import 'package:shared_preferences/shared_preferences.dart';
import '../../../app/config/app_config.dart';
import '../../../core/api/dio_client.dart';
import '../../../core/storage/secure_storage_service.dart';

class AuthRepository {
  static const _userKey = 'bh_user_profile';

  Future<Map<String, dynamic>> login(String phone, String password) async {
    final res = await DioClient.instance.post('/auth/login', data: {
      'phone': phone.trim(),
      'password': password,
    });
    final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
    await _persistSession(data['token'].toString(), Map<String, dynamic>.from(data['user'] as Map), refreshToken: data['refresh_token']?.toString());
    return data;
  }

  Future<Map<String, dynamic>> signInWithGoogle() async {
    if (AppConfig.googleServerClientId.isEmpty) {
      throw Exception('Google Sign-In key is not set (GOOGLE_CLIENT_ID). Use Mobile/PIN login or Explore Demo Mode.');
    }
    try {
      final googleSignIn = GoogleSignIn(
        scopes: ['email', 'profile'],
        clientId: kIsWeb ? AppConfig.googleServerClientId : null,
        serverClientId: kIsWeb ? null : AppConfig.googleServerClientId,
      );
      final account = await googleSignIn.signIn();
      if (account == null) {
        throw Exception('Google sign-in cancelled');
      }
      final auth = await account.authentication;
      final idToken = auth.idToken;
      final accessToken = auth.accessToken;
      if ((idToken == null || idToken.isEmpty) && (accessToken == null || accessToken.isEmpty)) {
        throw Exception('Google token missing. Verify Web Client ID (--dart-define=GOOGLE_CLIENT_ID=...) and Android SHA-1 in Google Cloud Console.');
      }
      final res = await DioClient.instance.post('/auth/google', data: {
        if (idToken != null && idToken.isNotEmpty) 'id_token': idToken,
        if (accessToken != null && accessToken.isNotEmpty) 'access_token': accessToken,
      });
      final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
      await _persistSession(data['token'].toString(), Map<String, dynamic>.from(data['user'] as Map), refreshToken: data['refresh_token']?.toString());
      return data;
    } on PlatformException catch (e) {
      if ((e.message ?? '').contains('10:')) {
        throw Exception('Google Sign-In config error (code 10): Add your Android app SHA-1 fingerprint to Google Cloud Console.');
      }
      throw Exception('Google Sign-In failed: ${e.message ?? e.code}');
    }
  }

  Future<Map<String, dynamic>> register(Map<String, dynamic> payload) async {
    final res = await DioClient.instance.post('/auth/register', data: payload);
    final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
    await _persistSession(data['token'].toString(), Map<String, dynamic>.from(data['user'] as Map), refreshToken: data['refresh_token']?.toString());
    return data;
  }

  Future<Map<String, dynamic>> demoLogin() async {
    final res = await DioClient.instance.post('/auth/demo', data: {});
    final data = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
    await _persistSession(data['token'].toString(), Map<String, dynamic>.from(data['user'] as Map), refreshToken: data['refresh_token']?.toString());
    return data;
  }

  Future<Map<String, dynamic>> fetchMe() async {
    final res = await DioClient.instance.get('/auth/me');
    final user = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user));
    return user;
  }

  Future<Map<String, dynamic>> updateProfile(Map<String, dynamic> payload) async {
    final res = await DioClient.instance.put('/users/profile', data: payload);
    final updated = Map<String, dynamic>.from(DioClient.unwrap(res) as Map);
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(updated));
    return updated;
  }

  Future<(String?, Map<String, dynamic>?)> loadSavedSession() async {
    final token = await SecureStorageService.readToken();
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_userKey);
    Map<String, dynamic>? user;
    if (raw != null && raw.isNotEmpty) {
      user = jsonDecode(raw) as Map<String, dynamic>;
    }
    return (token, user);
  }

  Future<void> logout() async {
    try {
      await DioClient.instance.post('/auth/logout');
    } catch (_) {}
    try {
      await GoogleSignIn().signOut();
    } catch (_) {}
    await SecureStorageService.clearToken();
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_userKey);
    await prefs.remove('bh_cached_ledger');
    await prefs.remove('bh_cached_employers');
  }

  Future<void> _persistSession(String token, Map<String, dynamic> user, {String? refreshToken}) async {
    await SecureStorageService.saveToken(token);
    if (refreshToken != null && refreshToken.isNotEmpty) {
      await SecureStorageService.saveRefreshToken(refreshToken);
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_userKey, jsonEncode(user));
  }
}

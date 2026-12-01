import 'package:dio/dio.dart';
import '../../app/config/app_config.dart';
import '../storage/secure_storage_service.dart';

class ApiError implements Exception {
  final String message;
  final int? statusCode;
  ApiError(this.message, [this.statusCode]);

  @override
  String toString() => message;
}

class DioClient {
  static Dio? _instance;
  static bool _isRefreshing = false;

  static Dio get instance {
    _instance ??= _createDio();
    return _instance!;
  }

  static Future<bool> _tryRefreshToken(Dio dio) async {
    if (_isRefreshing) return false;
    final refreshToken = await SecureStorageService.readRefreshToken();
    if (refreshToken == null || refreshToken.isEmpty) return false;
    _isRefreshing = true;
    try {
      final refreshDio = Dio(BaseOptions(baseUrl: AppConfig.apiBaseUrl, headers: {'Content-Type': 'application/json'}));
      final res = await refreshDio.post('/auth/refresh', data: {'refresh_token': refreshToken});
      final data = unwrap(res);
      if (data is Map && data['token'] != null) {
        await SecureStorageService.saveToken(data['token'].toString());
        if (data['refresh_token'] != null) {
          await SecureStorageService.saveRefreshToken(data['refresh_token'].toString());
        }
        return true;
      }
      return false;
    } catch (_) {
      return false;
    } finally {
      _isRefreshing = false;
    }
  }

  static Dio _createDio() {
    final dio = Dio(
      BaseOptions(
        baseUrl: AppConfig.apiBaseUrl,
        connectTimeout: const Duration(seconds: 60),
        receiveTimeout: const Duration(seconds: 60),
        headers: {'Content-Type': 'application/json'},
      ),
    );

    dio.interceptors.add(
      InterceptorsWrapper(
        onRequest: (options, handler) async {
          final token = await SecureStorageService.readToken();
          if (token != null && token.isNotEmpty) {
            options.headers['Authorization'] = 'Bearer $token';
          }
          handler.next(options);
        },
        onError: (err, handler) async {
          final status = err.response?.statusCode;
          final reqPath = err.requestOptions.path;
          if (status == 401 &&
              !reqPath.contains('/auth/refresh') &&
              !reqPath.contains('/auth/login') &&
              err.requestOptions.extra['retried'] != true) {
            final refreshed = await _tryRefreshToken(dio);
            if (refreshed) {
              final newToken = await SecureStorageService.readToken();
              err.requestOptions.headers['Authorization'] = 'Bearer $newToken';
              err.requestOptions.extra['retried'] = true;
              try {
                final retryRes = await dio.fetch(err.requestOptions);
                return handler.resolve(retryRes);
              } catch (_) {}
            }
          }
          final data = err.response?.data;
          String msg = 'Network error. Please check your connection.';
          if (data is Map && data['message'] != null) {
            msg = data['message'].toString();
          } else if (err.message != null) {
            msg = err.message!;
          }
          handler.reject(
            DioException(
              requestOptions: err.requestOptions,
              response: err.response,
              error: ApiError(msg, err.response?.statusCode),
              type: err.type,
            ),
          );
        },
      ),
    );
    return dio;
  }

  static dynamic unwrap(Response res) {
    final body = res.data;
    if (body is Map<String, dynamic> && body.containsKey('data')) {
      return body['data'];
    }
    return body;
  }

  static String extractError(Object e) {
    if (e is DioException && e.error is ApiError) {
      return (e.error as ApiError).message;
    }
    return e.toString();
  }
}

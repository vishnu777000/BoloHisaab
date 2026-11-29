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

  static Dio get instance {
    _instance ??= _createDio();
    return _instance!;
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
        onError: (err, handler) {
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

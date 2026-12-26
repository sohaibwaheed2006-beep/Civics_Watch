import 'dart:async';

import 'package:dio/dio.dart';
import 'package:flutter/foundation.dart';

import 'api_error.dart';
import 'config.dart';
import 'token_store.dart';

/// Thin wrapper over Dio that knows the backend's conventions:
///
/// * attaches the bearer token,
/// * retries once when the connection dropped (a sleeping Render instance or a
///   flaky mobile network), but never after a full timeout,
/// * reports an expired session (401) so the app can sign the user out,
/// * converts every failure into an [ApiException].
///
/// Request and response bodies stay in the backend's snake_case; the model
/// classes read and write those keys directly.
class ApiClient {
  ApiClient({required String baseUrl, required this.tokenStore, Dio? dio, this.retryDelay = const Duration(seconds: 2)})
    : dio =
          dio ??
          Dio(
            BaseOptions(
              connectTimeout: AppConfig.requestTimeout,
              receiveTimeout: AppConfig.requestTimeout,
              sendTimeout: AppConfig.requestTimeout,
              headers: {'Accept': 'application/json'},
            ),
          ) {
    this.baseUrl = baseUrl;
    this.dio.interceptors.add(InterceptorsWrapper(onRequest: _onRequest, onError: _onError));
  }

  final Dio dio;
  final TokenStore tokenStore;
  final Duration retryDelay;
  String? _token;

  /// Called when an authenticated request comes back 401 (token expired or
  /// revoked). The auth controller listens and clears the session.
  VoidCallback? onUnauthorized;

  String get baseUrl => dio.options.baseUrl;
  set baseUrl(String value) {
    dio.options.baseUrl = value.endsWith('/') ? value.substring(0, value.length - 1) : value;
  }

  bool get hasToken => _token != null;

  Future<void> loadToken() async => _token = await tokenStore.readToken();

  Future<void> setToken(String? token) async {
    _token = token;
    if (token == null) {
      await tokenStore.clear();
    } else {
      await tokenStore.writeToken(token);
    }
  }

  /// Origin of the API (`https://host:port`), used for `/health` and for the
  /// relative photo URLs the local-disk storage backend returns.
  Uri get origin {
    final uri = Uri.parse(baseUrl);
    return Uri(scheme: uri.scheme, host: uri.host, port: uri.hasPort ? uri.port : null);
  }

  /// Photo URLs are absolute for object storage (Supabase CDN) but relative
  /// (`/api/v1/reports/photos/{id}/content`) for local disk storage.
  String resolveUrl(String url) {
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return origin.resolve(url).toString();
  }

  /// Ping `/health` so a sleeping server starts waking while the user reads
  /// the sign-in screen or picks a photo. Best effort, never throws.
  Future<bool> warmUp() async {
    try {
      final res = await dio.getUri<dynamic>(origin.resolve('/health'), options: Options(extra: {_kNoRetry: true}));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  // --- Verbs ---------------------------------------------------------------

  Future<dynamic> get(String path, {Map<String, dynamic>? query}) =>
      _send(() => dio.get<dynamic>(path, queryParameters: _clean(query)));

  Future<dynamic> post(String path, {Object? body, Map<String, dynamic>? query, Duration? timeout}) => _send(
    () => dio.post<dynamic>(
      path,
      data: body,
      queryParameters: _clean(query),
      options: timeout == null ? null : Options(sendTimeout: timeout, receiveTimeout: timeout),
    ),
  );

  Future<dynamic> patch(String path, {Object? body}) => _send(() => dio.patch<dynamic>(path, data: body));

  Future<dynamic> delete(String path) => _send(() => dio.delete<dynamic>(path));

  Future<dynamic> _send(Future<Response<dynamic>> Function() call) async {
    try {
      final res = await call();
      return res.data;
    } on DioException catch (e) {
      throw ApiException.from(e);
    }
  }

  /// Drop null values so optional filters are simply not sent (the backend
  /// rejects e.g. an empty `search`).
  static Map<String, dynamic>? _clean(Map<String, dynamic>? query) {
    if (query == null) return null;
    return {
      for (final entry in query.entries)
        if (entry.value != null && entry.value != '') entry.key: entry.value,
    };
  }

  // --- Interceptors ----------------------------------------------------------

  static const _kNoRetry = 'no_retry';
  static const _kRetried = 'retried';

  void _onRequest(RequestOptions options, RequestInterceptorHandler handler) {
    final token = _token;
    if (token != null) options.headers['Authorization'] = 'Bearer $token';
    handler.next(options);
  }

  Future<void> _onError(DioException error, ErrorInterceptorHandler handler) async {
    final options = error.requestOptions;

    // No response at all (connection dropped while the server was waking):
    // retry once after a short pause. Timeouts already waited long enough.
    final dropped =
        error.type == DioExceptionType.connectionError ||
        (error.type == DioExceptionType.unknown && error.response == null);
    if (dropped && options.extra[_kRetried] != true && options.extra[_kNoRetry] != true) {
      options.extra[_kRetried] = true;
      await Future<void>.delayed(retryDelay);
      try {
        if (options.data is FormData) {
          // A multipart body is a one-shot stream; resend a fresh copy.
          options.data = (options.data as FormData).clone();
        }
        final response = await dio.fetch<dynamic>(options);
        return handler.resolve(response);
      } on DioException catch (retryError) {
        return handler.next(retryError);
      }
    }

    // 401 on anything but the login call itself means the stored session is
    // no longer valid.
    if (error.response?.statusCode == 401 && !options.path.endsWith('/auth/login') && _token != null) {
      onUnauthorized?.call();
    }
    handler.next(error);
  }
}

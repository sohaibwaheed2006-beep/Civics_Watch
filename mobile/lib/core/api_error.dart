import 'package:dio/dio.dart';

/// A failed API call, normalised from whatever went wrong (network, timeout,
/// or one of the backend's error envelopes) into something a screen can show.
class ApiException implements Exception {
  ApiException({
    required this.message,
    this.code,
    this.status,
    this.fieldErrors = const {},
    this.isNetworkError = false,
    this.isTimeout = false,
  });

  /// Human-readable, safe to show to the user.
  final String message;

  /// Stable backend error code (`not_found`, `conflict`, `photo_not_recognized`,
  /// ...). Branch on this rather than on [message].
  final String? code;
  final int? status;

  /// Field name -> problem, from validation errors.
  final Map<String, String> fieldErrors;

  /// The server could not be reached at all (or took too long).
  final bool isNetworkError;
  final bool isTimeout;

  bool get isAuthError => status == 401 || status == 403;

  @override
  String toString() => 'ApiException($status, $code): $message';

  static const _timeoutMessage =
      'The server took too long to respond. It may still be starting up, so try '
      'again in a few seconds.';
  static const _offlineMessage =
      'Cannot reach the server. Check your internet connection or the server '
      'address.';

  /// Turn any error thrown by a request into an [ApiException].
  factory ApiException.from(Object error) {
    if (error is ApiException) return error;
    if (error is DioException) return _fromDio(error);
    return ApiException(message: error.toString());
  }

  static ApiException _fromDio(DioException e) {
    switch (e.type) {
      case DioExceptionType.connectionTimeout:
      case DioExceptionType.sendTimeout:
      case DioExceptionType.receiveTimeout:
      case DioExceptionType.transformTimeout:
        return ApiException(message: _timeoutMessage, isNetworkError: true, isTimeout: true);
      case DioExceptionType.connectionError:
        return ApiException(message: _offlineMessage, isNetworkError: true);
      case DioExceptionType.badCertificate:
        return ApiException(
          message: 'A secure connection to the server could not be established.',
          isNetworkError: true,
        );
      case DioExceptionType.cancel:
        return ApiException(message: 'The request was cancelled.');
      case DioExceptionType.badResponse:
        return _fromResponse(e.response);
      case DioExceptionType.unknown:
        if (e.response != null) return _fromResponse(e.response);
        return ApiException(message: _offlineMessage, isNetworkError: true);
    }
  }

  static ApiException _fromResponse(Response<dynamic>? response) {
    final status = response?.statusCode;
    final data = response?.data;

    if (data is Map) {
      // Canonical backend envelope: { error: { code, message, details: [...] } }
      final envelope = data['error'];
      if (envelope is Map) {
        final fields = <String, String>{};
        final details = envelope['details'];
        if (details is List) {
          for (final item in details) {
            if (item is! Map) continue;
            // `field` looks like "body.email" / "query.page" / "__request__".
            final raw = (item['field'] ?? '').toString();
            final name = raw.split('.').last;
            final msg = item['message']?.toString();
            if (name.isNotEmpty && name != 'body' && name != '__request__' && msg != null) {
              fields[name] = msg;
            }
          }
        }
        final message = envelope['message']?.toString();
        return ApiException(
          message: (message == null || message.isEmpty)
              ? 'Something went wrong. Please check the information and try again.'
              : message,
          code: envelope['code']?.toString(),
          status: status,
          fieldErrors: fields,
        );
      }

      // Plain FastAPI validation: { detail: [{ loc: [...], msg }] }
      final detail = data['detail'];
      if (detail is List) {
        final fields = <String, String>{};
        final messages = <String>[];
        for (final item in detail) {
          if (item is! Map) continue;
          final loc = item['loc'];
          final name = loc is List && loc.isNotEmpty ? loc.last.toString() : '';
          final msg = item['msg']?.toString() ?? '';
          if (name.isNotEmpty && name != 'body') {
            fields[name] = msg;
            messages.add('$name: $msg');
          } else {
            messages.add(msg);
          }
        }
        return ApiException(
          message: messages.isEmpty ? 'Validation error. Please check the entered fields.' : messages.join('. '),
          status: status,
          fieldErrors: fields,
        );
      }
      if (detail is String) return ApiException(message: detail, status: status);
      final message = data['message'];
      if (message is String) return ApiException(message: message, status: status);
    }

    return ApiException(message: _defaultMessage(status), status: status);
  }

  static String _defaultMessage(int? status) {
    switch (status) {
      case 400:
        return 'The request was invalid.';
      case 401:
        return 'Your session has expired. Please sign in again.';
      case 403:
        return 'You do not have permission to do that.';
      case 404:
        return 'That item could not be found.';
      case 409:
        return 'That conflicts with the current state. Refresh and try again.';
      case 413:
        return 'That file is too large.';
      case 429:
        return 'Too many requests. Please wait a moment and try again.';
      case 500:
      case 502:
      case 503:
      case 504:
        return 'The server had a problem. Please try again shortly.';
      default:
        return 'An unexpected error occurred.';
    }
  }
}

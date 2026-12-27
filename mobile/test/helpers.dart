// A stand-in for the network, and one report as the server sends it.

import 'dart:convert';
import 'dart:typed_data';

import 'package:dio/dio.dart';

typedef FakeHandler = FakeResponse Function(RequestOptions options);

class FakeResponse {
  const FakeResponse(this.status, [this.body]);
  final int status;
  final Object? body;
}

/// A Dio adapter that answers from [handler] (or throws a connection error
/// when it returns null), recording every request.
class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final FakeResponse? Function(RequestOptions options) handler;
  final requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    final response = handler(options);
    if (response == null) {
      throw DioException.connectionError(requestOptions: options, reason: 'offline');
    }
    return ResponseBody.fromString(
      response.body == null ? '' : jsonEncode(response.body),
      response.status,
      headers: {
        Headers.contentTypeHeader: ['application/json'],
      },
    );
  }

  @override
  void close({bool force = false}) {}
}

/// A `ReportRead` payload exactly as the FastAPI backend serialises it.
Map<String, dynamic> backendReport({
  int id = 7,
  String status = 'assigned',
  String category = 'garbage',
  int? citizenId = 2,
  int? workerId = 4,
  String? deadline,
}) => {
  'id': id,
  'title': 'Overflowing bin on Elm St',
  'category': category,
  'priority': 'high',
  'status': status,
  'latitude': 40.71,
  'longitude': -74.0,
  'citizen_id': citizenId,
  'department_id': 3,
  'department_name': 'Sanitation',
  'assigned_worker_id': workerId,
  'assigned_worker_name': 'Dave Miller',
  'created_at': '2026-11-01T10:00:00Z',
  'updated_at': '2026-11-02T10:00:00+00:00',
  'deadline_at': deadline,
  'resolved_at': null,
  'vote_count': 3,
  'description': 'The public bin has been overflowing for days.',
  'citizen_name': 'Carl Citizen',
  'citizen_email': 'citizen@example.com',
  'location_text': '12 Elm St',
  'ai_confidence': 0.91,
  'resolution_flagged_for_review': false,
  'spam_flagged': false,
};

import 'package:dio/dio.dart';

import '../core/api_client.dart';
import '../models/json.dart';
import '../models/paged.dart';
import '../models/picked_photo.dart';
import '../models/report.dart';
import '../models/report_view.dart';

/// Filters for `GET /reports`. Only the values that are set are sent: the
/// backend rejects unknown values (e.g. a status of "all") with a 422.
class ReportQuery {
  const ReportQuery({
    this.page = 1,
    this.pageSize = 20,
    this.search,
    this.view,
    this.category,
    this.priority,
    this.departmentId,
    this.assignedWorkerId,
    this.sortBy = 'created_at',
    this.descending = true,
  });

  final int page;
  final int pageSize;
  final String? search;
  final ReportView? view;
  final ReportCategory? category;
  final ReportPriority? priority;
  final int? departmentId;
  final int? assignedWorkerId;

  /// One of the backend's sortable fields: id, created_at, updated_at,
  /// priority, status, deadline_at.
  final String sortBy;
  final bool descending;

  ReportQuery copyWith({int? page}) => ReportQuery(
    page: page ?? this.page,
    pageSize: pageSize,
    search: search,
    view: view,
    category: category,
    priority: priority,
    departmentId: departmentId,
    assignedWorkerId: assignedWorkerId,
    sortBy: sortBy,
    descending: descending,
  );

  Map<String, dynamic> toQuery() => {
    'page': page,
    'page_size': pageSize,
    'search': (search?.trim().isEmpty ?? true) ? null : search!.trim(),
    'status': view?.statuses.map((s) => s.value).toList(),
    'unassigned': view == ReportView.unassigned ? true : null,
    'overdue': view == ReportView.overdue ? true : null,
    'category': category?.value,
    'priority': priority?.value,
    'department_id': departmentId,
    'assigned_worker_id': assignedWorkerId,
    'sort_by': sortBy,
    'sort_order': descending ? 'desc' : 'asc',
  };
}

class ReportService {
  ReportService(this._api);
  final ApiClient _api;

  /// Paginated list. The backend scopes it by role from the token: citizens
  /// see their own reports, workers their own queue, admins everything.
  Future<Paged<Report>> list(ReportQuery query) async =>
      Paged.fromJson(await _api.get('/reports', query: query.toQuery()), Report.fromJson);

  /// The whole community, for the map (unscoped, no citizen PII).
  Future<List<Report>> map({ReportStatus? status, ReportCategory? category, int limit = 500}) async {
    final data = await _api.get(
      '/reports/map',
      query: {'limit': limit, 'status': status?.value, 'category': category?.value},
    );
    return asList(data).map((e) => Report.fromJson(asJson(e))).toList();
  }

  Future<Report> get(int id) async => Report.fromJson(asJson(await _api.get('/reports/$id')));

  Future<List<ReportPhoto>> photos(int id) async =>
      asList(await _api.get('/reports/$id/photos')).map((e) => ReportPhoto.fromJson(asJson(e))).toList();

  Future<List<StatusHistoryEntry>> history(int id) async =>
      asList(await _api.get('/reports/$id/history')).map((e) => StatusHistoryEntry.fromJson(asJson(e))).toList();

  Future<VoteState> votes(int id) async => VoteState.fromJson(asJson(await _api.get('/reports/$id/votes')));

  /// The report plus its photos, history and vote state. Only the report
  /// itself is required; the extras degrade to empty if they fail.
  Future<ReportDetail> detail(int id) async {
    final report = await get(id);
    final results = await Future.wait<Object?>([
      photos(id).then<Object?>((v) => v, onError: (_) => const <ReportPhoto>[]),
      history(id).then<Object?>((v) => v, onError: (_) => const <StatusHistoryEntry>[]),
      votes(id).then<Object?>((v) => v, onError: (_) => null),
    ]);
    return ReportDetail(
      report: report,
      photos: results[0] as List<ReportPhoto>,
      history: results[1] as List<StatusHistoryEntry>,
      votes: results[2] as VoteState?,
    );
  }

  /// Creates the report from a JSON body, then uploads the photo on the
  /// separate multipart endpoint. A photo failure must not lose the report
  /// that was already created, so it is reported back instead of thrown.
  Future<({Report report, Object? photoError})> create({
    required String title,
    required String description,
    required ReportCategory category,
    required double latitude,
    required double longitude,
    String? address,
    PickedPhoto? photo,
  }) async {
    final body = <String, dynamic>{
      'title': title,
      'description': description,
      'category': category.value,
      'latitude': latitude,
      'longitude': longitude,
    };
    if (address != null && address.trim().isNotEmpty) {
      final text = address.trim();
      body['location_text'] = text.length > 500 ? text.substring(0, 500) : text;
    }
    final report = Report.fromJson(asJson(await _api.post('/reports', body: body)));

    Object? photoError;
    if (photo != null) {
      try {
        await uploadPhoto(report.id, photo);
      } catch (e) {
        photoError = e;
      }
    }
    return (report: report, photoError: photoError);
  }

  Future<ReportPhoto> uploadPhoto(int reportId, PickedPhoto photo) async {
    final parts = photo.mimeType.split('/');
    final form = FormData.fromMap({
      'file': MultipartFile.fromBytes(
        photo.bytes,
        filename: photo.filename,
        contentType: DioMediaType(parts.first, parts.length > 1 ? parts[1] : 'jpeg'),
      ),
    });
    return ReportPhoto.fromJson(asJson(await _api.post('/reports/$reportId/photos', body: form)));
  }

  /// `POST /reports/{id}/status`. The schema accepts only `{status, note}`.
  Future<Report> updateStatus(int id, ReportStatus status, {String? note}) async {
    final body = <String, dynamic>{'status': status.value};
    if (note != null && note.trim().isNotEmpty) body['note'] = note.trim();
    return Report.fromJson(asJson(await _api.post('/reports/$id/status', body: body)));
  }

  /// `POST /reports/{id}/assign` (admin). The department is derived from the
  /// worker by the backend.
  Future<void> assign(
    int id, {
    required int workerId,
    ReportPriority? priority,
    DateTime? deadline,
    String? notes,
  }) async {
    final body = <String, dynamic>{'worker_id': workerId};
    if (priority != null) body['priority'] = priority.value;
    if (deadline != null) body['deadline'] = deadline.toUtc().toIso8601String();
    if (notes != null && notes.trim().isNotEmpty) body['notes'] = notes.trim();
    await _api.post('/reports/$id/assign', body: body);
  }

  /// Toggles the caller's vote. Voting on your own report is refused (403).
  Future<VoteState> toggleUpvote(int id) async => VoteState.fromJson(asJson(await _api.post('/reports/$id/upvote')));

  /// Citizens may delete their own report only while it is still submitted.
  Future<void> delete(int id) async => _api.delete('/reports/$id');
}

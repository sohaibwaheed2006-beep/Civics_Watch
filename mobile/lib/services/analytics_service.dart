// The numbers for administrators.

import '../core/api_client.dart';
import '../models/analytics.dart';
import '../models/json.dart';
import '../models/report.dart';

class AnalyticsService {
  AnalyticsService(this._api);
  final ApiClient _api;

  /// One summary composed from the five analytics endpoints, fetched in
  /// parallel, for the last [days] days or all time. Missing values default to
  /// zero / empty.
  Future<AnalyticsSummary> summary({int? days, DateTime? now}) async {
    final today = (now ?? DateTime.now()).toUtc();
    final from = days == null ? null : DateTime.utc(today.year, today.month, today.day - (days - 1));
    final query = from == null ? null : {'date_from': from.toIso8601String()};
    final results = await Future.wait([
      _api.get('/analytics/overview', query: query),
      _api.get('/analytics/reports-by-status', query: query),
      _api.get('/analytics/reports-by-category', query: query),
      _api.get('/analytics/reports-over-time', query: query),
      _api.get('/analytics/department-performance', query: query),
    ]);
    final overview = asJson(results[0]);
    final overTime =
        asList(results[3])
            .map((e) {
              final j = asJson(e);
              final day = DateTime.tryParse(str(j['day'] ?? j['date']) ?? '');
              return day == null ? null : DayCount(day, toInt(j['count'] ?? j['submitted']), toInt(j['resolved']));
            })
            .whereType<DayCount>()
            .toList()
          ..sort((a, b) => a.day.compareTo(b.day));

    return AnalyticsSummary(
      totalReports: toInt(overview['total_reports']),
      openReports: toInt(overview['open_reports']),
      resolvedReports: toInt(overview['resolved_reports']),
      rejectedReports: toInt(overview['rejected_reports']),
      overdueReports: toInt(overview['overdue_reports']),
      reportsLast7Days: toInt(overview['reports_last_7_days']),
      averageResolutionHours: doubleOrNull(overview['average_resolution_hours']),
      onTimeRate: doubleOrNull(overview['on_time_rate']),
      byStatus: asList(results[1]).map((e) {
        final j = asJson(e);
        return StatusCount(ReportStatus.parse(j['status']), toInt(j['count']));
      }).toList(),
      byCategory: asList(results[2]).map((e) {
        final j = asJson(e);
        return CategoryCount(ReportCategory.parse(j['category']), toInt(j['count']));
      }).toList(),
      overTime: fillDays(overTime, from: from, to: today),
      departments: asList(results[4]).map((e) {
        final j = asJson(e);
        return DepartmentMetric(
          departmentId: toInt(j['department_id']),
          departmentName: str(j['department_name']) ?? 'Department',
          totalReports: toInt(j['total_reports']),
          resolvedReports: toInt(j['resolved_reports']),
          overdueReports: toInt(j['overdue_reports']),
          averageResolutionHours: doubleOrNull(j['average_resolution_hours']),
          onTimeRate: doubleOrNull(j['on_time_rate']),
        );
      }).toList(),
    );
  }
}

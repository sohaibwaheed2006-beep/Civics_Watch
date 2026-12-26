import 'json.dart';

/// A worker's live score for the current month (`/bonus/current-leaderboard`).
class WorkerScore {
  const WorkerScore({
    required this.workerId,
    required this.workerName,
    required this.resolvedCount,
    required this.averageRating,
    required this.onTimeRate,
    required this.totalScore,
    this.averageHoursToResolve,
  });

  final int workerId;
  final String workerName;
  final int resolvedCount;
  final double averageRating;
  final double? averageHoursToResolve;
  final double onTimeRate;
  final double totalScore;

  factory WorkerScore.fromJson(Json json) => WorkerScore(
    workerId: toInt(json['worker_id']),
    workerName: str(json['worker_name']) ?? 'Worker #${json['worker_id']}',
    resolvedCount: toInt(json['resolved_count']),
    averageRating: toDouble(json['average_rating']),
    averageHoursToResolve: doubleOrNull(json['average_hours_to_resolve']),
    onTimeRate: toDouble(json['on_time_rate']),
    totalScore: toDouble(json['total_score']),
  );
}

/// A recorded worker-of-the-month award (`/bonus`).
class WorkerBonus {
  const WorkerBonus({
    required this.id,
    required this.periodYear,
    required this.periodMonth,
    required this.workerId,
    required this.resolvedCount,
    required this.averageRating,
    required this.onTimeRate,
    required this.totalScore,
    this.workerName,
  });

  final int id;
  final int periodYear;
  final int periodMonth;
  final int workerId;
  final String? workerName;
  final int resolvedCount;
  final double averageRating;
  final double onTimeRate;
  final double totalScore;

  String get period => '$periodYear-${periodMonth.toString().padLeft(2, '0')}';

  factory WorkerBonus.fromJson(Json json) => WorkerBonus(
    id: toInt(json['id']),
    periodYear: toInt(json['period_year']),
    periodMonth: toInt(json['period_month']),
    workerId: toInt(json['worker_id']),
    workerName: str(json['worker_name']),
    resolvedCount: toInt(json['resolved_count']),
    averageRating: toDouble(json['average_rating']),
    onTimeRate: toDouble(json['on_time_rate']),
    totalScore: toDouble(json['total_score']),
  );
}

/// A citizen's rating of the worker who resolved their report.
class Review {
  const Review({required this.id, required this.rating, required this.updatedAt, this.comment});

  final int id;
  final int rating;
  final String? comment;
  final DateTime updatedAt;

  factory Review.fromJson(Json json) => Review(
    id: toInt(json['id']),
    rating: toInt(json['rating']),
    comment: str(json['comment']),
    updatedAt: toDate(json['updated_at'] ?? json['created_at']),
  );
}

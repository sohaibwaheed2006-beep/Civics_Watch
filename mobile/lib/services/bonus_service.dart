import '../core/api_client.dart';
import '../models/bonus.dart';
import '../models/json.dart';

class BonusService {
  BonusService(this._api);
  final ApiClient _api;

  Future<List<WorkerScore>> leaderboard() async =>
      asList(await _api.get('/bonus/current-leaderboard')).map((e) => WorkerScore.fromJson(asJson(e))).toList();

  Future<List<WorkerBonus>> recent({int limit = 3}) async =>
      asList(await _api.get('/bonus', query: {'limit': limit})).map((e) => WorkerBonus.fromJson(asJson(e))).toList();

  /// Admin: record last month's worker of the month. Returns null when no
  /// worker qualified (nothing resolved that month).
  Future<WorkerBonus?> awardPreviousMonth({bool overwrite = false}) async {
    final data = await _api.post('/bonus/award/previous-month', query: {'overwrite': overwrite});
    return data is Map ? WorkerBonus.fromJson(asJson(data)) : null;
  }
}

class ReviewService {
  ReviewService(this._api);
  final ApiClient _api;

  /// The signed-in citizen's rating for a report, or null if none yet.
  Future<Review?> mine(int reportId) async {
    final data = await _api.get('/reports/$reportId/review');
    return data is Map ? Review.fromJson(asJson(data)) : null;
  }

  /// Creates or updates the rating (upsert on the backend).
  Future<Review> submit(int reportId, int rating, {String? comment}) async {
    final text = comment?.trim();
    return Review.fromJson(
      asJson(
        await _api.post(
          '/reports/$reportId/review',
          body: {'rating': rating, 'comment': (text == null || text.isEmpty) ? null : text},
        ),
      ),
    );
  }
}

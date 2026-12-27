// A citizen's rating of a repair.

import '../core/api_client.dart';
import '../models/json.dart';
import '../models/review.dart';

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

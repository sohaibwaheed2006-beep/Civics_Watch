import 'json.dart';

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

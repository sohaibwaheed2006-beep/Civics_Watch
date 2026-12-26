/// Tolerant JSON readers. The backend is strict about what it accepts but the
/// app should never crash because an optional field is missing or a number
/// arrives as a string.
library;

typedef Json = Map<String, dynamic>;

Json asJson(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.map((k, v) => MapEntry(k.toString(), v));
  return <String, dynamic>{};
}

List<dynamic> asList(Object? value) {
  if (value is List) return value;
  // A paginated envelope ({items, meta}) where a plain list was expected.
  if (value is Map && value['items'] is List) return value['items'] as List;
  return const [];
}

String? str(Object? value) {
  if (value == null) return null;
  final s = value.toString();
  return s.isEmpty ? null : s;
}

int? intOrNull(Object? value) {
  if (value is int) return value;
  if (value is num) return value.toInt();
  if (value is String) return int.tryParse(value);
  return null;
}

int toInt(Object? value, [int fallback = 0]) => intOrNull(value) ?? fallback;

double? doubleOrNull(Object? value) {
  if (value is num) return value.toDouble();
  if (value is String) return double.tryParse(value);
  return null;
}

double toDouble(Object? value, [double fallback = 0]) => doubleOrNull(value) ?? fallback;

bool toBool(Object? value, [bool fallback = false]) {
  if (value is bool) return value;
  if (value is String) return value.toLowerCase() == 'true';
  if (value is num) return value != 0;
  return fallback;
}

/// Parses an ISO-8601 timestamp to local time. Naive timestamps (no offset)
/// from the backend are UTC.
DateTime? dateOrNull(Object? value) {
  if (value is! String || value.isEmpty) return null;
  var text = value;
  final hasZone = RegExp(r'(Z|[+-]\d{2}:?\d{2})$').hasMatch(text);
  if (!hasZone && text.contains('T')) text = '${text}Z';
  return DateTime.tryParse(text)?.toLocal();
}

DateTime toDate(Object? value) => dateOrNull(value) ?? DateTime.fromMillisecondsSinceEpoch(0);

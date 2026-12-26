import 'json.dart';

/// The backend's pagination envelope: `{items: [...], meta: {page, page_size,
/// total_items, total_pages, has_next, has_previous}}`.
class Paged<T> {
  const Paged({
    required this.items,
    required this.page,
    required this.pageSize,
    required this.totalItems,
    required this.totalPages,
  });

  final List<T> items;
  final int page;
  final int pageSize;
  final int totalItems;
  final int totalPages;

  bool get hasNext => page < totalPages;

  factory Paged.fromJson(Object? raw, T Function(Json) parse) {
    final json = asJson(raw);
    final items = asList(raw is List ? raw : json['items']).map((e) => parse(asJson(e))).toList();
    final meta = asJson(json['meta']);
    final pageSize = toInt(meta['page_size'], items.length);
    final total = toInt(meta['total_items'], items.length);
    final pages = intOrNull(meta['total_pages']) ?? (pageSize > 0 ? (total / pageSize).ceil() : 0);
    return Paged(items: items, page: toInt(meta['page'], 1), pageSize: pageSize, totalItems: total, totalPages: pages);
  }

  Paged<R> map<R>(R Function(T) convert) => Paged(
    items: items.map(convert).toList(),
    page: page,
    pageSize: pageSize,
    totalItems: totalItems,
    totalPages: totalPages,
  );
}

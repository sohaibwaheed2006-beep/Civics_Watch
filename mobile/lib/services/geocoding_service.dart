import 'package:dio/dio.dart';
import 'package:latlong2/latlong.dart';

import '../core/config.dart';

/// Address <-> coordinates via OpenStreetMap Nominatim (free, keyless, and the
/// same data as the map tiles). Its usage policy asks for an identifying
/// User-Agent and roughly one request per second, which the UI respects by
/// only geocoding on explicit actions.
///
/// Every failure returns null so a geocoding outage never blocks a report.
class GeocodingService {
  GeocodingService([Dio? dio])
    : _dio =
          dio ??
          Dio(
            BaseOptions(
              baseUrl: 'https://nominatim.openstreetmap.org',
              connectTimeout: const Duration(seconds: 10),
              receiveTimeout: const Duration(seconds: 10),
              headers: {'User-Agent': AppConfig.userAgent, 'Accept': 'application/json'},
            ),
          );

  final Dio _dio;

  Future<String?> reverse(double lat, double lng) async {
    try {
      final res = await _dio.get<dynamic>(
        '/reverse',
        queryParameters: {'format': 'json', 'lat': lat, 'lon': lng, 'zoom': 18, 'addressdetails': 0},
      );
      final data = res.data;
      if (data is Map && data['display_name'] is String) return data['display_name'] as String;
      return null;
    } catch (_) {
      return null;
    }
  }

  Future<LatLng?> search(String address) async {
    final query = address.trim();
    if (query.length < 3) return null;
    try {
      final res = await _dio.get<dynamic>('/search', queryParameters: {'format': 'json', 'q': query, 'limit': 1});
      final data = res.data;
      if (data is List && data.isNotEmpty && data.first is Map) {
        final first = data.first as Map;
        final lat = double.tryParse('${first['lat']}');
        final lng = double.tryParse('${first['lon']}');
        if (lat != null && lng != null) return LatLng(lat, lng);
      }
      return null;
    } catch (_) {
      return null;
    }
  }
}

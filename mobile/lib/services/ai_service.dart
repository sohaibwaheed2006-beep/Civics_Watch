import 'package:dio/dio.dart';

import '../core/api_client.dart';
import '../core/api_error.dart';
import '../core/config.dart';
import '../models/ai.dart';
import '../models/json.dart';
import '../models/picked_photo.dart';

class AiService {
  AiService(this._api);
  final ApiClient _api;

  static const _defaultRetakeReason =
      'Move closer so the problem fills the picture, and make sure there is '
      'enough light.';

  /// What a photo shows. Never throws: every failure maps onto a [PhotoAnalysis]
  /// so the caller can choose between "retake the photo" and "try again".
  Future<PhotoAnalysis> analyzePhoto(PickedPhoto photo) async {
    final parts = photo.mimeType.split('/');
    final form = FormData.fromMap({
      'file': MultipartFile.fromBytes(
        photo.bytes,
        filename: photo.filename,
        contentType: DioMediaType(parts.first, parts.length > 1 ? parts[1] : 'jpeg'),
      ),
    });
    try {
      final data = VisionAutoFill.fromJson(
        asJson(await _api.post('/ai/vision/analyze', body: form, timeout: AppConfig.photoAnalysisTimeout)),
      );
      if (data.isSpam || !data.issueDetected) {
        return PhotoRetake(data.retakeReason ?? data.spamReason ?? _defaultRetakeReason);
      }
      return PhotoDetected(data);
    } catch (error) {
      final e = ApiException.from(error);
      // A 4xx about the photo itself (unreadable, wrong type, too large):
      // a different photo is the fix.
      if (e.code == 'photo_not_recognized' || const [400, 409, 413, 415, 422].contains(e.status)) {
        return PhotoRetake(e.message.isEmpty ? _defaultRetakeReason : e.message);
      }
      // Network, 401, 5xx, vision_unavailable: the photo is fine.
      if (e.isNetworkError) {
        return const PhotoUnavailable(
          'The server did not answer. It may still be starting up, so try again in '
          'a few seconds. If it keeps happening, check your internet '
          'connection.',
        );
      }
      return const PhotoUnavailable('Try again in a moment, or fill in the details yourself.');
    }
  }

  /// Admin: suggested department + worker for triage.
  Future<AutoRouteSuggestion> autoRoute(int reportId) async =>
      AutoRouteSuggestion.fromJson(asJson(await _api.get('/ai/reports/$reportId/auto-route')));

  /// Other reports grouped into the same incident.
  Future<IncidentCluster> cluster(int reportId) async =>
      IncidentCluster.fromJson(asJson(await _api.get('/ai/reports/$reportId/cluster')));
}

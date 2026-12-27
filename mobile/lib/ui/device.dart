import 'package:geolocator/geolocator.dart';
import 'package:image_picker/image_picker.dart';
import 'package:latlong2/latlong.dart';

import '../core/config.dart';
import '../models/picked_photo.dart';

/// A fresh GPS fix, or null when location is off, denied, or too slow. A
/// cached fix is deliberately not used: it could be from somewhere else
/// entirely, and the citizen is asked to place the pin instead.
Future<LatLng?> currentLocation() async {
  try {
    if (!await Geolocator.isLocationServiceEnabled()) return null;
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission == LocationPermission.denied || permission == LocationPermission.deniedForever) {
      return null;
    }
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(accuracy: LocationAccuracy.high, timeLimit: Duration(seconds: 12)),
    );
    return LatLng(position.latitude, position.longitude);
  } catch (_) {
    return null;
  }
}

/// The place at once when the person allowed it before. Never asks.
Future<LatLng?> locationIfAllowed() async {
  try {
    final permission = await Geolocator.checkPermission();
    final allowed = permission == LocationPermission.always || permission == LocationPermission.whileInUse;
    return allowed ? await currentLocation() : null;
  } catch (_) {
    return null;
  }
}

class PhotoPickResult {
  const PhotoPickResult.photo(PickedPhoto this.photo) : error = null;
  const PhotoPickResult.error(String this.error) : photo = null;
  const PhotoPickResult.cancelled() : photo = null, error = null;

  final PickedPhoto? photo;
  final String? error;
}

/// True while the camera or gallery is open. On a slow phone a second tap can
/// land before the camera has appeared, and image_picker only handles one
/// pick at a time: a second launch loses the photo from the first. Extra taps
/// are ignored until the open picker returns.
bool _picking = false;

/// Take or choose a photo, shrunk so it uploads quickly on mobile data and
/// stays under the server's 5 MB limit.
Future<PhotoPickResult> pickPhoto(ImageSource source) async {
  if (_picking) return const PhotoPickResult.cancelled();
  _picking = true;
  try {
    return await _pickPhoto(source);
  } finally {
    _picking = false;
  }
}

Future<PhotoPickResult> _pickPhoto(ImageSource source) async {
  final XFile? file;
  try {
    file = await ImagePicker().pickImage(
      source: source,
      maxWidth: 1920,
      maxHeight: 1920,
      imageQuality: 85,
      preferredCameraDevice: CameraDevice.rear,
    );
  } catch (_) {
    return PhotoPickResult.error(
      source == ImageSource.camera
          ? 'Could not open the camera. Allow camera access in Settings, or choose a photo from your gallery.'
          : 'Could not open your photos. Allow photo access in Settings and try again.',
    );
  }
  if (file == null) return const PhotoPickResult.cancelled();

  final bytes = await file.readAsBytes();
  final mime = PickedPhoto.sniffMimeType(bytes);
  if (mime == null) {
    return const PhotoPickResult.error('Only JPG, PNG and WebP photos are supported.');
  }
  if (bytes.length > AppConfig.maxPhotoBytes) {
    return const PhotoPickResult.error('That photo is larger than 5 MB. Please choose a smaller one.');
  }
  final ext = switch (mime) {
    'image/png' => 'png',
    'image/webp' => 'webp',
    _ => 'jpg',
  };
  final name = file.name.isNotEmpty ? file.name : 'photo-${DateTime.now().millisecondsSinceEpoch}.$ext';
  return PhotoPickResult.photo(PickedPhoto(bytes: bytes, filename: name, mimeType: mime));
}

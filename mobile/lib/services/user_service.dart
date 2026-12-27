import '../core/api_client.dart';
import '../models/json.dart';
import '../models/paged.dart';
import '../models/user.dart';

/// Admin-only user directory.
class UserService {
  UserService(this._api);
  final ApiClient _api;

  Future<Paged<User>> list({
    int page = 1,
    int pageSize = 20,
    String? search,
    Role? role,
    int? departmentId,
    bool? isActive,
  }) async {
    final data = await _api.get(
      '/users',
      query: {
        'page': page,
        'page_size': pageSize,
        'search': (search?.trim().isEmpty ?? true) ? null : search!.trim(),
        'role': role?.value,
        'department_id': departmentId,
        'is_active': isActive,
      },
    );
    return Paged.fromJson(data, User.fromJson);
  }

  /// Active field workers, optionally limited to one department (for dispatch).
  /// Hospital staff are workers to the server too, but they repair nothing.
  Future<List<User>> workers({int? departmentId}) async => (await list(
    role: Role.worker,
    departmentId: departmentId,
    isActive: true,
    pageSize: 100,
  )).items.where((u) => !u.isHospitalStaff).toList();

  /// For a department, which fixes reports, or for a hospital, which answers
  /// calls for help.
  Future<User> createWorker({
    required String fullName,
    required String email,
    required String password,
    int? departmentId,
    int? hospitalId,
    String? phone,
  }) async {
    final body = <String, dynamic>{
      'full_name': fullName.trim(),
      'email': email.trim(),
      'password': password,
      'department_id': ?departmentId,
      'hospital_id': ?hospitalId,
    };
    if (phone != null && phone.trim().isNotEmpty) body['phone'] = phone.trim();
    return User.fromJson(asJson(await _api.post('/users/workers', body: body)));
  }

  /// `PATCH /users/{id}` (admin). Only the keys passed are changed.
  Future<User> update(int id, Map<String, dynamic> changes) async =>
      User.fromJson(asJson(await _api.patch('/users/$id', body: changes)));
}

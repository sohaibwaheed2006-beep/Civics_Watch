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

  /// Active workers, optionally limited to one department (for dispatch).
  Future<List<User>> workers({int? departmentId}) async =>
      (await list(role: Role.worker, departmentId: departmentId, isActive: true, pageSize: 100)).items;

  Future<User> createWorker({
    required String fullName,
    required String email,
    required String password,
    required int departmentId,
    String? phone,
  }) async {
    final body = <String, dynamic>{
      'full_name': fullName.trim(),
      'email': email.trim(),
      'password': password,
      'department_id': departmentId,
    };
    if (phone != null && phone.trim().isNotEmpty) body['phone'] = phone.trim();
    return User.fromJson(asJson(await _api.post('/users/workers', body: body)));
  }

  /// `PATCH /users/{id}` (admin). Only the keys passed are changed.
  Future<User> update(int id, Map<String, dynamic> changes) async =>
      User.fromJson(asJson(await _api.patch('/users/$id', body: changes)));
}

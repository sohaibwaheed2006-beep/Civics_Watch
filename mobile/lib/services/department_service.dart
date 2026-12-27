// The city departments.

import '../core/api_client.dart';
import '../models/department.dart';
import '../models/json.dart';
import '../models/paged.dart';

class DepartmentService {
  DepartmentService(this._api);
  final ApiClient _api;

  /// Active departments by default (what a picker wants); admins managing
  /// departments pass [includeInactive].
  Future<List<Department>> list({bool includeInactive = false}) async {
    final data = await _api.get(
      '/departments',
      query: {'page': 1, 'page_size': 100, 'include_inactive': includeInactive ? true : null},
    );
    return Paged.fromJson(data, Department.fromJson).items;
  }

  Future<Department> create({required String name, String? description, required int defaultSlaHours}) async {
    final body = <String, dynamic>{'name': name.trim(), 'default_sla_hours': defaultSlaHours};
    if (description != null && description.trim().isNotEmpty) {
      body['description'] = description.trim();
    }
    return Department.fromJson(asJson(await _api.post('/departments', body: body)));
  }

  Future<Department> update(int id, Map<String, dynamic> changes) async =>
      Department.fromJson(asJson(await _api.patch('/departments/$id', body: changes)));
}

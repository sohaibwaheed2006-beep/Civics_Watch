// A city department, with the time it has for a repair.

import 'json.dart';

class Department {
  const Department({
    required this.id,
    required this.name,
    required this.isActive,
    required this.defaultSlaHours,
    required this.workerCount,
    required this.createdAt,
    this.description,
  });

  final int id;
  final String name;
  final String? description;
  final bool isActive;
  final int defaultSlaHours;
  final int workerCount;
  final DateTime createdAt;

  factory Department.fromJson(Json json) => Department(
    id: toInt(json['id']),
    name: str(json['name']) ?? 'Department',
    description: str(json['description']),
    isActive: toBool(json['is_active'], true),
    defaultSlaHours: toInt(json['default_sla_hours'], 72),
    workerCount: toInt(json['worker_count']),
    createdAt: toDate(json['created_at']),
  );
}

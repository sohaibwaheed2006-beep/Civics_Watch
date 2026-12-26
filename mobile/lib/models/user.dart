import 'dart:convert';

import 'json.dart';

enum Role {
  citizen('citizen', 'Citizen'),
  admin('admin', 'Administrator'),
  worker('worker', 'Field worker');

  const Role(this.value, this.label);
  final String value;
  final String label;

  static Role parse(Object? value) => Role.values.firstWhere((r) => r.value == value, orElse: () => Role.citizen);
}

/// Mirrors the backend's `UserRead`. Note it carries `department_id` but not
/// the department's name; screens look the name up from the departments list.
class User {
  const User({
    required this.id,
    required this.fullName,
    required this.email,
    required this.role,
    required this.isActive,
    required this.createdAt,
    this.phone,
    this.isVerified = false,
    this.departmentId,
    this.updatedAt,
  });

  final int id;
  final String fullName;
  final String email;
  final Role role;
  final String? phone;
  final bool isActive;
  final bool isVerified;
  final int? departmentId;
  final DateTime createdAt;
  final DateTime? updatedAt;

  factory User.fromJson(Json json) => User(
    id: toInt(json['id']),
    fullName: str(json['full_name']) ?? 'Unnamed user',
    email: str(json['email']) ?? '',
    role: Role.parse(json['role']),
    phone: str(json['phone']),
    isActive: toBool(json['is_active'], true),
    isVerified: toBool(json['is_verified']),
    departmentId: intOrNull(json['department_id']),
    createdAt: toDate(json['created_at']),
    updatedAt: dateOrNull(json['updated_at']),
  );

  Json toJson() => {
    'id': id,
    'full_name': fullName,
    'email': email,
    'role': role.value,
    'phone': phone,
    'is_active': isActive,
    'is_verified': isVerified,
    'department_id': departmentId,
    'created_at': createdAt.toUtc().toIso8601String(),
    'updated_at': updatedAt?.toUtc().toIso8601String(),
  };

  String encode() => jsonEncode(toJson());
  static User? decode(String? raw) {
    if (raw == null) return null;
    try {
      return User.fromJson(asJson(jsonDecode(raw)));
    } catch (_) {
      return null;
    }
  }

  String get initials {
    final parts = fullName.trim().split(RegExp(r'\s+')).where((p) => p.isNotEmpty).toList();
    if (parts.isEmpty) return '?';
    if (parts.length == 1) return parts.first.substring(0, 1).toUpperCase();
    return (parts.first.substring(0, 1) + parts.last.substring(0, 1)).toUpperCase();
  }
}

// Is every photo there, and is each one used?

import 'dart:io';

import 'package:flutter_test/flutter_test.dart';
import 'package:neighborhood_reporter/models/report.dart';
import 'package:neighborhood_reporter/ui/meta.dart';

void main() {
  test('every photo the app names is in the app', () {
    final named = {
      for (final category in ReportCategory.values) category.photo,
      for (final name in ['Electrical', 'Plumbing', 'Water', 'General Works']) ?departmentPhoto(name),
    };
    for (final file in Directory('lib').listSync(recursive: true).whereType<File>()) {
      for (final match in RegExp(r"'(assets/photos/[a-z_/-]+\.webp)'").allMatches(file.readAsStringSync())) {
        named.add(match.group(1)!);
      }
    }
    expect(named.length, greaterThanOrEqualTo(10));
    for (final path in named) {
      expect(File(path).existsSync(), isTrue, reason: path);
    }
    // And nothing is shipped that no screen uses.
    final shipped = Directory('assets/photos').listSync(recursive: true).whereType<File>();
    expect(shipped.map((f) => f.path.replaceAll(r'\', '/')).where((p) => !named.contains(p)), isEmpty);
  });
}

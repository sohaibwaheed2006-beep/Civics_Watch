import 'package:material_ui/material_ui.dart';

import '../../ui/widgets/common.dart';
import '../../ui/widgets/hold_button.dart';

/// Title, optional explanation and fields in a sheet that stays above the
/// keyboard.
class SheetBody extends StatelessWidget {
  const SheetBody({super.key, required this.title, this.message, required this.children});
  final String title;
  final String? message;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(20, 0, 20, MediaQuery.viewInsetsOf(context).bottom + 16),
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Semantics(header: true, child: Text(title, style: theme.textTheme.titleLarge)),
              if (message != null) ...[
                const SizedBox(height: 4),
                Text(message!, style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.onSurfaceVariant)),
              ],
              const SizedBox(height: 16),
              ...children,
            ],
          ),
        ),
      ),
    );
  }
}

/// Asks for an optional note before a change. Returns null when dismissed.
/// With [hold], the button has to be held, for changes that are hard to undo.
Future<String?> askForNote(
  BuildContext context, {
  required String title,
  required String message,
  required String action,
  String label = 'Note (optional)',
  bool hold = false,
  int maxLength = 1000,
}) => showModalBottomSheet<String>(
  context: context,
  isScrollControlled: true,
  builder: (_) =>
      _NoteSheet(title: title, message: message, action: action, label: label, hold: hold, maxLength: maxLength),
);

class _NoteSheet extends StatefulWidget {
  const _NoteSheet({
    required this.title,
    required this.message,
    required this.action,
    required this.label,
    required this.hold,
    required this.maxLength,
  });
  final String title;
  final String message;
  final String action;
  final String label;
  final bool hold;
  final int maxLength;

  @override
  State<_NoteSheet> createState() => _NoteSheetState();
}

class _NoteSheetState extends State<_NoteSheet> {
  final _note = TextEditingController();

  @override
  void dispose() {
    _note.dispose();
    super.dispose();
  }

  void _confirm() => Navigator.pop(context, _note.text.trim());

  @override
  Widget build(BuildContext context) => SheetBody(
    title: widget.title,
    message: widget.message,
    children: [
      TextField(
        controller: _note,
        maxLength: widget.maxLength,
        minLines: 2,
        maxLines: 4,
        textCapitalization: TextCapitalization.sentences,
        decoration: InputDecoration(labelText: widget.label, alignLabelWithHint: true),
      ),
      const SizedBox(height: 8),
      if (widget.hold)
        HoldButton(label: widget.action, onConfirm: _confirm)
      else
        SubmitButton(label: widget.action, onPressed: _confirm),
    ],
  );
}

import 'package:material_ui/material_ui.dart';

import '../../models/report.dart';
import '../theme.dart';
import 'common.dart';
import 'net_image.dart';

/// Horizontal strip of report photos; tap one for a zoomable full-screen view.
class PhotoGallery extends StatelessWidget {
  const PhotoGallery({super.key, required this.photos, required this.category});

  final List<ReportPhoto> photos;
  final ReportCategory category;

  @override
  Widget build(BuildContext context) {
    if (photos.isEmpty) {
      return Row(
        children: [
          CategoryIconTile(category, size: 44),
          const SizedBox(width: 12),
          Expanded(
            child: Text(
              'No photos were attached to this report.',
              style: Theme.of(context).textTheme.bodyMedium
                  ?.copyWith(color: Theme.of(context).colorScheme.onSurfaceVariant),
            ),
          ),
        ],
      );
    }
    if (photos.length == 1) return AspectRatio(aspectRatio: 3 / 2, child: _thumb(context, 0));
    return SizedBox(
      height: 150,
      child: ListView.separated(
        scrollDirection: Axis.horizontal,
        itemCount: photos.length,
        separatorBuilder: (_, _) => const SizedBox(width: 10),
        itemBuilder: (context, index) => SizedBox(width: 200, child: _thumb(context, index)),
      ),
    );
  }

  Widget _thumb(BuildContext context, int index) => ClipRRect(
    borderRadius: BorderRadius.circular(AppRadius.control),
    child: Stack(
      fit: StackFit.expand,
      children: [
        Hero(
          tag: 'photo-${photos[index].id}',
          child: NetImage(
            photos[index].url,
            decodeWidth: photos.length == 1 ? MediaQuery.sizeOf(context).width : 260,
            label: 'Photo ${index + 1} of ${photos.length}. Opens full screen',
          ),
        ),
        Positioned(
          right: 8,
          bottom: 8,
          child: ExcludeSemantics(
            child: Container(
              padding: const EdgeInsets.all(5),
              decoration: BoxDecoration(
                color: Colors.black.withValues(alpha: 0.5),
                borderRadius: BorderRadius.circular(8),
              ),
              child: const Icon(Icons.zoom_out_map, size: 15, color: Colors.white),
            ),
          ),
        ),
        Material(
          type: MaterialType.transparency,
          child: InkWell(excludeFromSemantics: true, onTap: () => _open(context, index)),
        ),
      ],
    ),
  );

  void _open(BuildContext context, int index) {
    Navigator.of(context, rootNavigator: true).push(
      MaterialPageRoute<void>(
        fullscreenDialog: true,
        builder: (_) => _PhotoViewer(photos: photos, initialIndex: index),
      ),
    );
  }
}

class _PhotoViewer extends StatefulWidget {
  const _PhotoViewer({required this.photos, required this.initialIndex});
  final List<ReportPhoto> photos;
  final int initialIndex;

  @override
  State<_PhotoViewer> createState() => _PhotoViewerState();
}

class _PhotoViewerState extends State<_PhotoViewer> {
  late final PageController _controller = PageController(initialPage: widget.initialIndex);
  late int _index = widget.initialIndex;

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final single = widget.photos.length == 1;
    return Scaffold(
      backgroundColor: Colors.black,
      appBar: AppBar(
        backgroundColor: Colors.black,
        foregroundColor: Colors.white,
        title: Text(
          single ? 'Photo' : 'Photo ${_index + 1} of ${widget.photos.length}',
          style: const TextStyle(color: Colors.white),
        ),
      ),
      body: PageView.builder(
        controller: _controller,
        itemCount: widget.photos.length,
        onPageChanged: (i) => setState(() => _index = i),
        itemBuilder: (context, i) => InteractiveViewer(
          maxScale: 5,
          child: Center(
            child: Hero(
              tag: 'photo-${widget.photos[i].id}',
              child: NetImage(widget.photos[i].url, fit: BoxFit.contain, fallback: const SizedBox.shrink()),
            ),
          ),
        ),
      ),
    );
  }
}

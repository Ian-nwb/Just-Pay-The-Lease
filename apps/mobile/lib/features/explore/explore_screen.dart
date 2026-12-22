import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/icons.dart';
import '../../core/session.dart';
import '../../core/theme.dart';
import '../../core/widgets.dart';
import '../auth/sign_in_screen.dart';
import 'listing.dart';
import 'save_button.dart';
import 'search_sheet.dart';

class ExploreScreen extends ConsumerStatefulWidget {
  const ExploreScreen({super.key});
  @override
  ConsumerState<ExploreScreen> createState() => _ExploreScreenState();
}

class _ExploreScreenState extends ConsumerState<ExploreScreen> with SingleTickerProviderStateMixin {
  late final _tabs = TabController(length: Kind.values.length, vsync: this)..addListener(() => setState(() {}));

  @override
  void dispose() {
    _tabs.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final t = context.tone, kind = Kind.values[_tabs.index], search = ref.watch(searchProvider(kind));
    return AnnotatedRegion(
      value: barsFor(context),
      child: Scaffold(
        body: Column(children: [
          Container(
            decoration: BoxDecoration(color: t.surface, border: Border(bottom: BorderSide(color: t.line))),
            child: SafeArea(
              bottom: false,
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 0),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    const TabTitle('Find a place'),
                    const SizedBox(height: 14),
                    _SearchBox(kind: kind, search: search, onTap: () => openSearch(context, ref, kind)),
                  ]),
                ),
                const SizedBox(height: 8),
                TabBar(
                  controller: _tabs, isScrollable: true, tabAlignment: TabAlignment.start,
                  padding: const EdgeInsets.symmetric(horizontal: 6), labelPadding: const EdgeInsets.symmetric(horizontal: 14),
                  labelColor: t.ink, unselectedLabelColor: t.muted, dividerHeight: 0,
                  indicator: UnderlineTabIndicator(borderSide: BorderSide(color: t.link, width: 3)), indicatorSize: TabBarIndicatorSize.label,
                  labelStyle: Type.strong.copyWith(fontFamily: 'IBM Plex Sans'), unselectedLabelStyle: Type.strong.copyWith(fontWeight: FontWeight.w500, fontFamily: 'IBM Plex Sans'),
                  tabs: [for (final k in Kind.values) Tab(text: k.tab, height: 44)],
                ),
              ]),
            ),
          ),
          Expanded(child: TabBarView(controller: _tabs, children: [for (final k in Kind.values) _ResultList(k)])),
        ]),
      ),
    );
  }
}

class _SearchBox extends StatelessWidget {
  const _SearchBox({required this.kind, required this.search, required this.onTap});
  final Kind kind;
  final Search search;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Semantics(
      button: true, label: 'Search and filter',
      child: Material(
        color: t.surface,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: BorderSide(color: t.strong)),
        clipBehavior: Clip.antiAlias,
        child: InkWell(
          onTap: onTap,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 58),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 8),
              child: Row(children: [
                AppIcon(Ic.search, color: t.link),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(mainAxisSize: MainAxisSize.min, crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(search.where.isEmpty ? (kind == Kind.post ? 'What are you looking for?' : 'Where to?') : search.where, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.strong.copyWith(height: 1.3, color: t.ink)),
                    Text(describeSearch(kind, search), maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.tiny.copyWith(fontSize: 14, color: t.muted)),
                  ]),
                ),
                AppIcon(Ic.filter, color: t.ink),
              ]),
            ),
          ),
        ),
      ),
    );
  }
}

class _ResultList extends ConsumerStatefulWidget {
  const _ResultList(this.kind);
  final Kind kind;
  @override
  ConsumerState<_ResultList> createState() => _ResultListState();
}

class _ResultListState extends ConsumerState<_ResultList> with AutomaticKeepAliveClientMixin {
  @override
  bool get wantKeepAlive => true;

  @override
  Widget build(BuildContext context) {
    super.build(context);
    final kind = widget.kind, provider = resultsProvider(kind), results = ref.watch(provider);
    return Loaded(
      results,
      retry: () => ref.invalidate(provider),
      loading: const _Placeholders(),
      builder: (data) => RefreshIndicator(
        onRefresh: () => ref.refresh(provider.future),
        child: NotificationListener<ScrollNotification>(
          onNotification: (scroll) {
            if (scroll.metrics.axis == Axis.vertical && scroll.metrics.extentAfter < 600 && data.moreError == null) ref.read(provider.notifier).more();
            return false;
          },
          child: ListView.separated(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(20, 20, 20, 28),
            itemCount: data.items.length + 1,
            separatorBuilder: (_, _) => const SizedBox(height: 24),
            itemBuilder: (context, index) {
              if (index < data.items.length) return kind == Kind.post ? PostCard(data.items[index]) : ListingCard(data.items[index]);
              if (data.items.isEmpty) return _Nothing(kind);
              if (data.loadingMore) return const Center(child: CircularProgressIndicator(strokeWidth: 3));
              if (data.moreError != null) return Center(child: LinkBtn('Couldn’t load more. Try again', onTap: ref.read(provider.notifier).more));
              return const SizedBox.shrink();
            },
          ),
        ),
      ),
    );
  }
}

class _Nothing extends ConsumerWidget {
  const _Nothing(this.kind);
  final Kind kind;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!ref.watch(searchProvider(kind)).isEmpty) {
      return EmptyNote(title: 'No matches', body: 'Try another place or fewer filters.', button: 'Clear search', onTap: () => ref.read(searchProvider(kind).notifier).set(const Search()));
    }
    final what = switch (kind) { Kind.stay => 'short stays', Kind.home => 'homes', Kind.parking => 'parking spaces', Kind.land => 'land', Kind.post => 'posts' };
    return EmptyNote(title: 'Nothing here yet', body: 'New $what show up here as owners list them.');
  }
}

class _Placeholders extends StatelessWidget {
  const _Placeholders();
  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Loading',
    child: ListView(physics: const NeverScrollableScrollPhysics(), padding: const EdgeInsets.all(20), children: [
      for (var i = 0; i < 2; i++) ...[
        Container(height: 240, decoration: BoxDecoration(color: context.tone.sunk, borderRadius: BorderRadius.circular(18))),
        const SizedBox(height: 12),
        FractionallySizedBox(alignment: Alignment.centerLeft, widthFactor: 0.7, child: Container(height: 18, color: context.tone.sunk)),
        const SizedBox(height: 34),
      ],
    ]),
  );
}

class ListingCard extends StatelessWidget {
  const ListingCard(this.listing, {super.key});
  final Listing listing;

  @override
  Widget build(BuildContext context) {
    final t = context.tone;
    return Stack(children: [
      MergeSemantics(
        child: InkWell(
          borderRadius: BorderRadius.circular(18),
          onTap: () => context.push('/listing/${listing.kind.name}/${listing.id}', extra: listing.json.raw),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Photo(listing.photos.firstOrNull, height: 240),
            const SizedBox(height: 10),
            Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(listing.title, maxLines: 2, overflow: TextOverflow.ellipsis, style: Type.strong.copyWith(fontSize: 17, height: 1.3, color: t.ink)),
                  const SizedBox(height: 2),
                  Text(listing.place, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: t.body)),
                ]),
              ),
              const SizedBox(width: 14),
              ConstrainedBox(
                constraints: BoxConstraints(maxWidth: MediaQuery.sizeOf(context).width * 0.4),
                child: Column(crossAxisAlignment: CrossAxisAlignment.end, children: [
                  Text(listing.price, textAlign: TextAlign.right, style: Type.strong.copyWith(fontSize: 17, height: 1.3, color: t.ink)),
                  if (listing.priceNote.isNotEmpty) ...[const SizedBox(height: 2), Text(listing.priceNote, style: Type.small.copyWith(color: t.body))],
                ]),
              ),
            ]),
          ]),
        ),
      ),
      if (!listing.mine) Positioned(right: 10, top: 10, child: SaveButton(listing)),
    ]);
  }
}

/// A feed post: written by a host, with up and down votes.
class PostCard extends ConsumerWidget {
  const PostCard(this.post, {super.key});
  final Listing post;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, type = postTypes[post.json.str('listingType')];
    return Container(
      padding: const EdgeInsets.only(bottom: 18),
      decoration: BoxDecoration(border: Border(bottom: BorderSide(color: t.line))),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        InkWell(
          onTap: () => context.push('/listing/post/${post.id}', extra: post.json.raw),
          child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Row(children: [
              Avatar(post.hostName, size: 40),
              const SizedBox(width: 12),
              Expanded(
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(post.hostName, style: Type.strong.copyWith(color: t.ink)),
                  Text(shortWhen(post.json.date('createdAt')), style: Type.tiny.copyWith(fontSize: 14, color: t.muted)),
                ]),
              ),
              if (type != null) Tag(type),
            ]),
            const SizedBox(height: 12),
            Text(post.title, style: Type.section.copyWith(color: t.ink)),
            if (post.description.isNotEmpty) ...[
              const SizedBox(height: 4),
              Text(post.description, maxLines: 3, overflow: TextOverflow.ellipsis, style: Type.body.copyWith(color: t.body)),
            ],
            if (post.photos.isNotEmpty) ...[const SizedBox(height: 12), Photo(post.photos.first, height: 220)],
          ]),
        ),
        const SizedBox(height: 6),
        Row(children: [
          VoteButtons(post),
          Expanded(child: Text(post.place, textAlign: TextAlign.right, maxLines: 1, overflow: TextOverflow.ellipsis, style: Type.small.copyWith(color: t.muted))),
          if (!post.mine) SaveButton(post, plain: true),
        ]),
      ]),
    );
  }
}

class VoteButtons extends ConsumerWidget {
  const VoteButtons(this.post, {super.key, this.onVoted});
  final Listing post;
  final VoidCallback? onVoted;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final t = context.tone, mine = post.json.number('userVote').toInt();
    Future<void> vote(int value) async {
      if (!ref.read(sessionProvider).signedIn) return askSignIn(context, returnTo: '/listing/post/${post.id}');
      try {
        await ref.read(resultsProvider(Kind.post).notifier).vote(post, mine == value ? 0 : value);
        onVoted?.call();
      } catch (error) {
        if (context.mounted) toast(context, errorText(error));
      }
    }

    Widget button(int value, String label) => RotatedBox(quarterTurns: value == 1 ? 0 : 2, child: IconBtn(Ic.send, label: mine == value ? '$label, selected' : label, size: 21, color: mine == value ? t.link : t.muted, onTap: () => vote(value)));
    return Row(mainAxisSize: MainAxisSize.min, children: [
      button(1, 'Vote up'),
      Semantics(label: '${post.json.number('score')} points', excludeSemantics: true, child: Text('${post.json.number('score')}', style: Type.strong.copyWith(color: mine == 0 ? t.body : t.link))),
      button(-1, 'Vote down'),
    ]);
  }
}

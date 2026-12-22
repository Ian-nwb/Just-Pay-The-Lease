import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import '../../core/api.dart';
import '../../core/format.dart';
import '../../core/json.dart';
import '../../core/session.dart';

/// The five parts of the Market.
enum Kind {
  stay('Stays', 'stays'),
  home('Homes', 'homes'),
  parking('Parking', 'parking'),
  land('Land', 'land'),
  post('Feed', '');

  const Kind(this.tab, this.bookmarkPath);
  final String tab, bookmarkPath;
  static Kind of(String name) => values.firstWhere((k) => k.name == name, orElse: () => post);
}

const stayTypes = {'condo': 'Condo', 'hotel': 'Hotel', 'apartment': 'Apartment', 'house': 'House'};
const homeTypes = {'apartment': 'Apartment', 'condo': 'Condo', 'house': 'House', 'townhouse': 'Townhouse', 'studio': 'Studio', 'room': 'Room'};
const vehicles = {'car': 'Car', 'suv_van': 'SUV or van', 'motorcycle': 'Motorcycle'};
const zonings = {'commercial': 'Commercial', 'industrial': 'Industrial', 'agricultural': 'Agricultural', 'residential': 'Residential', 'mixed_use': 'Mixed use', 'institutional': 'Institutional', 'other': 'Other'};
const postTypes = {'renting': 'For rent', 'leasing': 'For lease', 'selling': 'For sale'};

/// One listing, whichever part of the Market it came from.
class Listing {
  const Listing(this.kind, this.json);
  final Kind kind;
  final Json json;

  String get id => json.id;
  String get key => '${kind.name}:$id';
  String get title => json.str('title', json.str('headline'));
  String get description => json.str('description', json.str('body'));
  bool get mine => json.flag('isOwner');
  Json get host => json.obj(kind == Kind.post ? 'author' : 'host');
  String get hostName => host.str('name', json.str('listedBy', 'the owner'));

  List<String> get photos => switch (kind) {
    Kind.home || Kind.land => json.strings('photos'),
    _ => [for (final item in json.list('media')) item.str('url')],
  };

  String get place => switch (kind) {
    Kind.land => [json.str('city'), json.str('province')].where((p) => p.isNotEmpty).join(', '),
    Kind.home => json.str('city'),
    _ => json.str('location'),
  };

  String get price => switch (kind) {
    Kind.stay => peso(json.number('pricePerNight')),
    Kind.home => peso(json.number('monthlyRent')),
    Kind.parking => peso(json.number('monthlyRate')),
    Kind.land => json.number('askingRate') > 0 ? peso((json.number('askingRate') * json.number('areaSqm')).round()) : 'Ask for price',
    Kind.post => '',
  };

  String get priceNote => switch (kind) {
    Kind.stay => 'a night',
    Kind.home || Kind.parking => 'a month',
    Kind.land => json.number('askingRate') > 0 ? 'a month' : '',
    Kind.post => '',
  };

  /// "Condo in Pasay City. 1 bedroom, up to 4 guests."
  String get summary {
    String sentence(String start, List<String> facts) {
      final details = facts.where((f) => f.isNotEmpty).join(', ');
      return '$start${place.isEmpty ? '' : ' in $place'}.${details.isEmpty ? '' : ' ${capital(details)}.'}';
    }

    String rooms(String key, String one) => json.number(key) > 0 ? plural(json.number(key), one) : '';
    String area() => json.number('areaSqm') > 0 ? plural(json.number('areaSqm'), 'sqm', 'sqm') : '';
    return switch (kind) {
      Kind.stay => sentence(stayTypes[json.str('stayType')] ?? 'Place', [rooms('bedrooms', 'bedroom'), 'up to ${plural(json.number('maxGuests', 1), 'guest')}']),
      Kind.home => sentence(homeTypes[json.str('homeType')] ?? 'Home', [rooms('bedrooms', 'bedroom'), rooms('bathrooms', 'bathroom'), area()]),
      Kind.parking => sentence(json.flag('covered') ? 'Covered parking' : 'Open parking', ['fits a ${(vehicles[json.str('vehicle')] ?? 'car').replaceFirst('Car', 'car').replaceFirst('Motorcycle', 'motorcycle')}']),
      Kind.land => sentence('${zonings[json.str('zoning')] ?? 'Land'} land', [area()]),
      Kind.post => place,
    };
  }

  Listing withJson(Map<String, dynamic> changes) => Listing(kind, Json({...json.raw, ...changes}));
}

/// What someone is looking for. Each tab uses the parts that apply to it.
@immutable
class Search {
  const Search({this.where = '', this.checkIn, this.checkOut, this.guests = 0, this.bedrooms = 0, this.maxPrice = 0, this.type = ''});
  final String where, type;
  final DateTime? checkIn, checkOut;
  final int guests, bedrooms, maxPrice;

  bool get isEmpty => this == const Search();

  Map<String, Object?> query(Kind kind) => switch (kind) {
    Kind.stay => {
      'location': where, 'stayType': type, if (guests > 0) 'guests': guests, if (maxPrice > 0) 'maxPrice': maxPrice,
      if (checkIn != null && checkOut != null) ...{'checkIn': isoDay(checkIn!), 'checkOut': isoDay(checkOut!)},
    },
    Kind.home => {'q': where, 'homeType': type, if (bedrooms > 0) 'bedrooms': bedrooms, if (maxPrice > 0) 'maxRent': maxPrice},
    Kind.parking => {'q': where, 'vehicle': type, if (maxPrice > 0) 'maxRate': maxPrice},
    Kind.land => {'q': where, 'zoning': type},
    Kind.post => {'q': where},
  };

  @override
  bool operator ==(Object other) =>
      other is Search && where == other.where && type == other.type && checkIn == other.checkIn && checkOut == other.checkOut && guests == other.guests && bedrooms == other.bedrooms && maxPrice == other.maxPrice;
  @override
  int get hashCode => Object.hash(where, type, checkIn, checkOut, guests, bedrooms, maxPrice);
}

class SearchController2 extends Notifier<Search> {
  SearchController2(this.kind);
  final Kind kind;
  @override
  Search build() => const Search();
  void set(Search next) => state = next;
}

final searchProvider = NotifierProvider.family<SearchController2, Search, Kind>(SearchController2.new);

class Results {
  const Results(this.items, {this.next, this.loadingMore = false, this.moreError});
  final List<Listing> items;

  /// What to ask for to get the following page: a cursor or a page number.
  final Object? next;
  final bool loadingMore;
  final String? moreError;
}

class ResultsController extends AsyncNotifier<Results> {
  ResultsController(this.kind);
  final Kind kind;

  String get _path => switch (kind) {
    Kind.stay => '/market/stays',
    Kind.home => '/homes',
    Kind.parking => '/market/parking',
    Kind.land => '/listings',
    Kind.post => '/market/posts',
  };
  bool get _paged => kind == Kind.home || kind == Kind.land;

  @override
  Future<Results> build() {
    ref.watch(userIdProvider);
    return _page(ref.watch(searchProvider(kind)), null);
  }

  Future<Results> _page(Search search, Object? from) async {
    final data = (await ref.read(apiProvider).get(_path, query: {...search.query(kind), _paged ? 'page' : 'cursor': from})).obj('data');
    final page = data.number('page', 1);
    return Results(
      [for (final item in data.list('items')) Listing(kind, item)],
      next: _paged ? (page < data.number('pages') ? page + 1 : null) : data['nextCursor'],
    );
  }

  Future<void> more() async {
    final now = state.value;
    if (now == null || now.next == null || now.loadingMore || state.isLoading) return;
    final search = ref.read(searchProvider(kind));
    state = AsyncData(Results(now.items, next: now.next, loadingMore: true));
    try {
      final page = await _page(search, now.next);
      if (!ref.mounted || search != ref.read(searchProvider(kind))) return;
      final seen = {for (final item in now.items) item.id};
      state = AsyncData(Results([...now.items, ...page.items.where((item) => !seen.contains(item.id))], next: page.next));
    } catch (error) {
      if (ref.mounted) state = AsyncData(Results(now.items, next: now.next, moreError: errorText(error)));
    }
  }

  /// 1 up, -1 down, 0 to take the vote back.
  Future<void> vote(Listing post, int value) async {
    final data = (await ref.read(apiProvider).post('/market/posts/${post.id}/vote', {'value': value})).obj('data');
    final now = state.value;
    if (!ref.mounted || now == null) return;
    state = AsyncData(Results([
      for (final item in now.items) item.id == post.id ? item.withJson({'upvoteCount': data['upvoteCount'], 'downvoteCount': data['downvoteCount'], 'score': data['score'], 'userVote': data['userVote'] ?? value}) : item,
    ], next: now.next));
  }
}

final resultsProvider = AsyncNotifierProvider.family<ResultsController, Results, Kind>(ResultsController.new);

final listingProvider = FutureProvider.autoDispose.family<Listing, (Kind, String)>((ref, target) async {
  ref.watch(userIdProvider);
  final (kind, id) = target;
  final path = switch (kind) {
    Kind.stay => '/market/stays/$id',
    Kind.home => '/homes/$id',
    Kind.parking => '/market/parking/$id',
    Kind.land => '/listings/$id',
    Kind.post => '/market/posts/$id',
  };
  return Listing(kind, (await ref.watch(apiProvider).get(path)).obj('data'));
});

/// Everything the person saved. Changes show at once and are undone if the server refuses.
class SavedController extends AsyncNotifier<List<Json>> {
  @override
  Future<List<Json>> build() async {
    if (ref.watch(userIdProvider) == null) return const [];
    final role = ref.read(sessionProvider).user!.role;
    if (role != Role.resident && role != Role.landlord && role != Role.business) return const [];
    return (await ref.watch(apiProvider).get('/market/bookmarks')).list('data');
  }

  static String keyOf(Json item) => '${item.str('targetType')}:${item.str('targetId')}';

  Future<void> toggle(Kind kind, String id, {String title = ''}) async {
    final before = state.value ?? const [], key = '${kind.name}:$id';
    final saved = before.any((item) => keyOf(item) == key);
    state = AsyncData(saved
        ? [for (final item in before) if (keyOf(item) != key) item]
        : [Json({'targetType': kind.name, 'targetId': id, 'title': title}), ...before]);
    try {
      await ref.read(apiProvider).post('/market/bookmarks/${kind == Kind.post ? '' : '${kind.bookmarkPath}/'}$id', {'bookmarked': !saved});
      if (ref.mounted) ref.invalidateSelf();
    } catch (_) {
      if (ref.mounted) state = AsyncData(before);
      rethrow;
    }
  }
}

final savedProvider = AsyncNotifierProvider<SavedController, List<Json>>(SavedController.new);
final savedKeysProvider = Provider<Set<String>>((ref) => {for (final item in ref.watch(savedProvider).value ?? const <Json>[]) SavedController.keyOf(item)});

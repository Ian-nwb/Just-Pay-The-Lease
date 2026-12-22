import 'package:flutter_test/flutter_test.dart';
import 'package:jptl/core/format.dart';
import 'package:jptl/core/json.dart';
import 'package:jptl/features/auth/password_rules.dart';
import 'package:jptl/features/explore/listing.dart';
import 'package:jptl/features/rent/rent.dart';
import 'package:jptl/features/repairs/report_screen.dart';
import 'package:jptl/features/repairs/tickets.dart';

void main() {
  test('amounts show centavos only when there are some', () {
    expect(peso(74000), '₱74,000');
    expect(peso(199190.55), '₱199,190.55');
  });

  test('a due date is the same Manila day however the server wrote it', () {
    expect(dayMonth(DateTime.parse('2026-12-05T00:00:00.000Z')), 'December 5');
    expect(dayMonth(DateTime.parse('2026-12-31T16:00:00.000Z')), 'January 1');
  });

  test('mobile numbers are stored one way', () {
    for (final typed in ['0917 123 4567', '9171234567', '+63 917 123 4567']) {
      expect(philippineMobile(typed), '+63 9171234567');
    }
    expect(philippineMobile('02 8123 4567'), isNull);
    expect(philippineMobile('0917'), isNull);
  });

  test('passwords follow the same two rules as the website', () {
    expect(passwordIsStrong('longenough1'), isTrue);
    expect(passwordIsStrong('longenough'), isFalse);
    expect(passwordIsStrong('short1'), isFalse);
  });

  test('a repair title is the first sentence, cut at a word', () {
    expect(titleFrom('The aircon blows warm air. Since last night.'), 'The aircon blows warm air');
    final long = titleFrom('Water keeps dripping from the ceiling right above the kitchen counter whenever it rains');
    expect(long.length, lessThanOrEqualTo(61));
    expect(long.endsWith('…'), isTrue);
  });

  group('the bill to pay', () {
    Rent rent(List<Map<String, Object?>> history) => Rent(Json({'history': history, 'currentStatement': {'totalMonthlyDue': 74000, 'dueDate': '2026-12-31T16:00:00.000Z'}}));

    test('is the oldest unpaid one', () {
      final r = rent([
        {'paymentId': 'jan', 'status': 'pending', 'amount': 100, 'outstandingBalance': 100, 'dueDate': '2027-01-05T00:00:00.000Z'},
        {'paymentId': 'dec', 'status': 'overdue', 'amount': 100, 'outstandingBalance': 40, 'dueDate': '2026-12-05T00:00:00.000Z'},
      ]);
      expect(r.openBill!.id, 'dec');
      expect(r.amountDue, 40);
    });

    test('is next month’s when everything is paid', () {
      final r = rent([{'paymentId': 'dec', 'status': 'paid', 'amount': 100, 'outstandingBalance': 0}]);
      expect(r.openBill, isNull);
      expect(r.amountDue, 74000);
    });

    test('is not asked for again while a receipt is being checked', () {
      final r = rent([{'paymentId': 'dec', 'status': 'pending', 'amount': 100, 'outstandingBalance': 100, 'reviewStatus': 'pending_review', 'dueDate': '2026-12-05T00:00:00.000Z'}]);
      expect(r.openBill!.inReview, isTrue);
      expect(r.openBill!.label.$1, 'Being checked');
    });
  });

  test('a visit planned for "today" is not shown on later days', () {
    Ticket planned(DateTime when) => Ticket(Json({
      'status': 'in_progress', 'assignedTechnician': {'name': 'Ramil Tolentino', 'eta': 'Today, 3:00 PM'},
      'statusHistory': [{'status': 'in_progress', 'timestamp': when.toUtc().toIso8601String()}],
    }));
    expect(planned(DateTime.now()).sentence, 'Ramil arrives today around 3:00 PM.');
    expect(planned(DateTime.now().subtract(const Duration(days: 3))).sentence, 'Ramil is working on it.');
  });

  test('listings describe themselves in one sentence', () {
    const stay = Listing(Kind.stay, Json({'stayType': 'condo', 'location': 'Pasay City', 'bedrooms': 1, 'maxGuests': 4, 'pricePerNight': 3500}));
    expect(stay.summary, 'Condo in Pasay City. 1 bedroom, up to 4 guests.');
    const land = Listing(Kind.land, Json({'askingRate': null, 'areaSqm': 20000, 'zoning': 'agricultural', 'city': 'Manolo Fortich', 'province': 'Bukidnon'}));
    expect(land.price, 'Ask for price');
    expect(land.summary, 'Agricultural land in Manolo Fortich, Bukidnon. 20,000 sqm.');
  });
}

import 'package:flutter_test/flutter_test.dart';
import 'package:jptl/core/json.dart';
import 'package:jptl/core/session.dart';
import 'package:jptl/features/push/places.dart';

String? open(Role role, String type, [String? about, String? id]) => placeFor(role, Json({'type': type, 'refModel': ?about, 'refId': ?id}));

void main() {
  test('a repair opens in the right place for whoever got the alert', () {
    expect(open(Role.resident, 'maintenance', 'Ticket', 't1'), '/repairs/t1');
    expect(open(Role.landlord, 'maintenance', 'Ticket', 't1'), '/work/repairs/t1');
    expect(open(Role.technician, 'maintenance', 'Ticket', 't1'), '/work/repairs/t1');
  });

  test('rent opens the resident’s history or the landlord’s bill', () {
    expect(open(Role.resident, 'payment', 'Payment', 'p1'), '/payments');
    expect(open(Role.manager, 'payment', 'Payment', 'p1'), '/work/rent/p1');
    expect(open(Role.landlord, 'payment'), '/work/rent');
    expect(open(Role.technician, 'payment', 'Payment', 'p1'), isNull);
  });

  test('messages open their conversation for everyone', () {
    for (final role in Role.values) {
      expect(open(role, 'system', 'MessageThread', 'm1'), '/chat/thread/m1');
    }
    expect(open(Role.resident, 'system', 'MarketConversation', 'c1'), '/chat/market/c1');
  });

  test('land bills aren’t in the landlord’s app, so nothing opens', () {
    expect(open(Role.landlord, 'payment', 'LandBill', 'b1'), isNull);
    expect(open(Role.business, 'payment', 'LandBill', 'b1'), '/home');
  });

  test('a notice from JPTL has nowhere to go', () => expect(open(Role.resident, 'system'), isNull));
}

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:jptl/core/api.dart';

void main() {
  test('an expired sign-in signs the person out, a wrong password does not', () async {
    var expired = 0;
    final api = Api(MockClient((request) async => http.Response('{"success":false,"message":"No"}', 401)))
      ..token = 'old'
      ..onExpired = () => expired++;
    await expectLater(api.patch('/auth/change-password'), throwsA(isA<ApiError>()));
    expect(expired, 0);
    await expectLater(api.get('/tenant/dash'), throwsA(isA<ApiError>()));
    expect(expired, 1);
  });

  test('the server’s own message reaches the person', () async {
    final api = Api(MockClient((_) async => http.Response('{"message":"These dates are already booked."}', 409)));
    await expectLater(api.post('/x'), throwsA(predicate((e) => e is ApiError && e.message == 'These dates are already booked.' && e.status == 409)));
  });

  test('an error page that is not JSON still gives a plain message', () async {
    final api = Api(MockClient((_) async => http.Response('<html>Bad gateway</html>', 502)));
    await expectLater(api.get('/x'), throwsA(predicate((e) => e is ApiError && !e.message.contains('html'))));
  });

  test('a dropped connection is retried for reads, never for writes', () async {
    var sent = 0;
    final api = Api(MockClient((_) async => ++sent == 1 ? throw http.ClientException('closed') : http.Response('{"ok":true}', 200)));
    expect((await api.get('/x')).flag('ok'), isTrue);
    expect(sent, 2);
    sent = 0;
    await expectLater(api.post('/pay'), throwsA(isA<ApiError>()));
    expect(sent, 1);
  });

  test('no connection is reported as offline', () async {
    final api = Api(MockClient((_) async => throw http.ClientException('refused')));
    await expectLater(api.get('/x'), throwsA(predicate((e) => e is ApiError && e.offline)));
  });

  test('empty filters are left out of the address', () async {
    late Uri asked;
    final api = Api(MockClient((request) async {
      asked = request.url;
      return http.Response('{}', 200);
    }));
    await api.get('/market/stays', query: {'location': '', 'guests': 2, 'stayType': null});
    expect(asked.queryParameters, {'guests': '2'});
  });
}

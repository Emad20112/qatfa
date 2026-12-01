import 'package:flutter_test/flutter_test.dart';
import 'package:qatfa/data/services/api_endpoints.dart';

void main() {
  group('ApiEndpoints', () {
    test('uses the Vercel API by default on mobile and desktop', () {
      expect(ApiEndpoints.baseUrl, ApiEndpoints.productionBaseUrl);
      expect(ApiEndpoints.desktopBaseUrl, ApiEndpoints.productionBaseUrl);
    });
  });
}

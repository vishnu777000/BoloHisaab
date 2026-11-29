import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:bolohisaab/app/app.dart';
import 'package:bolohisaab/core/utils/wage_calculator.dart';

void main() {
  group('WageCalculator unit tests', () {
    test('calculates standard 8 AM to 5 PM with 60 min break as 8.0 hours', () {
      expect(WageCalculator.calculateHours('08:00', '17:00', 60), 8.0);
    });

    test('calculates overnight shift accurately', () {
      expect(WageCalculator.calculateHours('22:00', '06:00', 30), 7.5);
    });

    test('calculates pending wage and prevents negative balance', () {
      expect(WageCalculator.calculatePending(600, 400), 200);
      expect(WageCalculator.calculatePending(600, 700), 0);
    });
  });

  testWidgets('BoloHisaabApp renders with Riverpod ProviderScope', (WidgetTester tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const ProviderScope(child: BoloHisaabApp()));
    expect(find.byType(BoloHisaabApp), findsOneWidget);
    await tester.pump(const Duration(seconds: 2));
    await tester.pump();
  });
}

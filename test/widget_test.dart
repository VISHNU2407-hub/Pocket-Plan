import 'package:flutter_test/flutter_test.dart';
import 'package:aitodo/main.dart';

void main() {
  testWidgets('AITodoApp builds cleanly', (WidgetTester tester) async {
    await tester.pumpWidget(const AITodoApp());
    expect(find.byType(AITodoApp), findsOneWidget);
  });
}

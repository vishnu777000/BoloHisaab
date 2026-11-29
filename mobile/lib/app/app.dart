import 'package:flutter/material.dart';
import '../core/theme.dart';
import 'router.dart';

class BoloHisaabApp extends StatelessWidget {
  const BoloHisaabApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp.router(
      title: 'BoloHisaab',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      routerConfig: appRouter,
    );
  }
}

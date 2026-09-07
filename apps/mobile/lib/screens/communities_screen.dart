import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

class CommunitiesScreen extends StatelessWidget {
  const CommunitiesScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(backgroundColor: ArewaColors.darkCard, title: const Text('Communities', style: TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.bold))),
      body: Center(child: Padding(padding: const EdgeInsets.all(ArewaSpacing.xl), child: Column(mainAxisSize: MainAxisSize.min, children: const [Icon(Icons.groups_2_outlined, size: 48, color: ArewaColors.accent500), SizedBox(height: ArewaSpacing.md), Text('Communities', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 18, fontWeight: FontWeight.bold)), SizedBox(height: ArewaSpacing.sm), Text('Discover community containers and their associated groups without changing group membership.', textAlign: TextAlign.center, style: TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 13))]))),
    );
  }
}

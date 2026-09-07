import 'package:flutter/material.dart';
import '../design_system/tokens.dart';

class ChannelsScreen extends StatelessWidget {
  const ChannelsScreen({super.key});

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: ArewaColors.darkBackground,
      appBar: AppBar(
        backgroundColor: ArewaColors.darkCard,
        title: const Text('Broadcast Channels', style: TextStyle(color: ArewaColors.darkTextPrimary, fontWeight: FontWeight.bold)),
      ),
      body: Center(
        child: Padding(
          padding: const EdgeInsets.all(ArewaSpacing.xl),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: const [
              Icon(Icons.campaign_outlined, size: 48, color: ArewaColors.accent500),
              SizedBox(height: ArewaSpacing.md),
              Text('Broadcast channels', style: TextStyle(color: ArewaColors.darkTextPrimary, fontSize: 18, fontWeight: FontWeight.bold)),
              SizedBox(height: ArewaSpacing.sm),
              Text('Channel discovery and publication delivery are available through the authenticated web/API foundation.', textAlign: TextAlign.center, style: TextStyle(color: ArewaColors.darkTextSecondary, fontSize: 13)),
            ],
          ),
        ),
      ),
    );
  }
}

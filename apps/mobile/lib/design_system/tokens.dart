import 'package:flutter/material.dart';

/// Centralized ArewaLink Brand and Semantic Colors for Flutter
class ArewaColors {
  // Brand Primary Green
  static const Color primary50 = Color(0xFFEBF5F0);
  static const Color primary100 = Color(0xFFD2E8DD);
  static const Color primary200 = Color(0xFFA5D2BC);
  static const Color primary300 = Color(0xFF73B896);
  static const Color primary400 = Color(0xFF419E70);
  static const Color primary500 = Color(0xFF1B8A5A);
  static const Color primary600 = Color(0xFF0F5A38); // Default Primary
  static const Color primary700 = Color(0xFF0B4228);
  static const Color primary800 = Color(0xFF072E1C);
  static const Color primary900 = Color(0xFF041B10);

  // Brand Accent Sahara Gold
  static const Color accent50 = Color(0xFFFDFBF0);
  static const Color accent100 = Color(0xFFFAF4D8);
  static const Color accent400 = Color(0xFFE5C158);
  static const Color accent500 = Color(0xFFD4AF37); // Default Accent Gold
  static const Color accent600 = Color(0xFFB89628);
  static const Color accent800 = Color(0xFF645112);

  // Surfaces & Backgrounds
  static const Color darkBackground = Color(0xFF0F1411);
  static const Color darkCard = Color(0xFF161E1A);
  static const Color darkBorder = Color(0xFF24322B);
  static const Color darkTextPrimary = Color(0xFFF0F4F2);
  static const Color darkTextSecondary = Color(0xFF9AAFA5);
  static const Color darkTextMuted = Color(0xFF677E73);

  static const Color lightBackground = Color(0xFFF8FAF9);
  static const Color lightCard = Color(0xFFFFFFFF);
  static const Color lightBorder = Color(0xFFE2E8E5);
  static const Color lightTextPrimary = Color(0xFF141D18);
  static const Color lightTextSecondary = Color(0xFF4F655A);
  static const Color lightTextMuted = Color(0xFF859C90);

  // Semantic Feedback
  static const Color success = Color(0xFF10B981);
  static const Color warning = Color(0xFFF59E0B);
  static const Color error = Color(0xFFEF4444);
  static const Color info = Color(0xFF3B82F6);
}

class ArewaSpacing {
  static const double xs = 4.0;
  static const double sm = 8.0;
  static const double md = 16.0;
  static const double lg = 24.0;
  static const double xl = 32.0;
  static const double xxl = 48.0;
}

class ArewaRadius {
  static const double sm = 4.0;
  static const double md = 8.0;
  static const double lg = 12.0;
  static const double xl = 16.0;
  static const double round = 9999.0;
}

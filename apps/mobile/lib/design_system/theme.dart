import 'package:flutter/material.dart';
import 'tokens.dart';

class ArewaLinkTheme {
  // Light ThemeData
  static final ThemeData lightTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.light,
    scaffoldBackgroundColor: ArewaColors.lightBackground,
    colorScheme: const ColorScheme.light(
      primary: ArewaColors.primary600,
      onPrimary: Colors.white,
      primaryContainer: ArewaColors.primary50,
      onPrimaryContainer: ArewaColors.primary900,
      secondary: ArewaColors.accent500,
      onSecondary: Colors.black,
      surface: ArewaColors.lightCard,
      onSurface: ArewaColors.lightTextPrimary,
      error: ArewaColors.error,
      onError: Colors.white,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: ArewaColors.lightCard,
      foregroundColor: ArewaColors.lightTextPrimary,
      elevation: 0,
      scrolledUnderElevation: 1,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: ArewaColors.lightCard,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(ArewaRadius.lg),
        side: const BorderSide(color: ArewaColors.lightBorder, width: 1),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: ArewaColors.lightCard,
      indicatorColor: ArewaColors.primary50,
      labelTextStyle: WidgetStateProperty.all(
        const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
      ),
    ),
  );

  // Dark ThemeData
  static final ThemeData darkTheme = ThemeData(
    useMaterial3: true,
    brightness: Brightness.dark,
    scaffoldBackgroundColor: ArewaColors.darkBackground,
    colorScheme: const ColorScheme.dark(
      primary: ArewaColors.primary500,
      onPrimary: Colors.white,
      primaryContainer: ArewaColors.primary700,
      onPrimaryContainer: ArewaColors.primary100,
      secondary: ArewaColors.accent400,
      onSecondary: Colors.black,
      surface: ArewaColors.darkCard,
      onSurface: ArewaColors.darkTextPrimary,
      error: ArewaColors.error,
      onError: Colors.white,
    ),
    appBarTheme: const AppBarTheme(
      backgroundColor: ArewaColors.darkCard,
      foregroundColor: ArewaColors.darkTextPrimary,
      elevation: 0,
      scrolledUnderElevation: 1,
      centerTitle: false,
    ),
    cardTheme: CardThemeData(
      color: ArewaColors.darkCard,
      elevation: 0,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(ArewaRadius.lg),
        side: const BorderSide(color: ArewaColors.darkBorder, width: 1),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: ArewaColors.darkCard,
      indicatorColor: ArewaColors.primary900,
      labelTextStyle: WidgetStateProperty.all(
        const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: ArewaColors.darkTextPrimary),
      ),
    ),
  );
}

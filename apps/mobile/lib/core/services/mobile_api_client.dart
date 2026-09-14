import 'dart:async';
import 'dart:convert';

import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';

import '../constants/app_constants.dart';

enum MobileApiErrorKind {
  network,
  timeout,
  authentication,
  authorization,
  notFound,
  server,
  malformedResponse,
  unknown,
}

class MobileApiException implements Exception {
  final MobileApiErrorKind kind;
  final int? statusCode;
  final String message;

  const MobileApiException({
    required this.kind,
    this.statusCode,
    required this.message,
  });

  @override
  String toString() => 'MobileApiException(kind: $kind, statusCode: $statusCode, message: $message)';
}

class MobileAuthSession {
  final String accessToken;
  final String refreshToken;
  final String userId;
  final String? deviceId;

  const MobileAuthSession({
    required this.accessToken,
    required this.refreshToken,
    required this.userId,
    this.deviceId,
  });

  Map<String, dynamic> toJson() {
    return {
      'accessToken': accessToken,
      'refreshToken': refreshToken,
      'userId': userId,
      'deviceId': deviceId,
    };
  }

  factory MobileAuthSession.fromJson(Map<String, dynamic> json) {
    return MobileAuthSession(
      accessToken: (json['accessToken'] ?? '').toString(),
      refreshToken: (json['refreshToken'] ?? '').toString(),
      userId: (json['userId'] ?? '').toString(),
      deviceId: json['deviceId']?.toString(),
    );
  }
}

class MobileSessionStore {
  static const String _sessionKey = 'arewalink_mobile_auth_session';

  Future<void> saveSession(MobileAuthSession session) async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_sessionKey, jsonEncode(session.toJson()));
  }

  Future<void> clearSession() async {
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_sessionKey);
  }

  Future<MobileAuthSession?> loadSession() async {
    final prefs = await SharedPreferences.getInstance();
    final raw = prefs.getString(_sessionKey);
    if (raw == null || raw.isEmpty) {
      return null;
    }

    try {
      final decoded = jsonDecode(raw);
      if (decoded is Map<String, dynamic>) {
        return MobileAuthSession.fromJson(decoded);
      }
      if (decoded is Map) {
        return MobileAuthSession.fromJson(Map<String, dynamic>.from(decoded));
      }
    } catch (_) {
      await clearSession();
    }

    return null;
  }
}

class MobileApiClient {
  final String baseUrl;
  final MobileSessionStore sessionStore;

  MobileApiClient({
    String? baseUrl,
    MobileSessionStore? sessionStore,
  })  : baseUrl = baseUrl ?? MobileConstants.defaultApiBaseUrl,
        sessionStore = sessionStore ?? MobileSessionStore();

  Future<Map<String, dynamic>> get(
    String path, {
    Map<String, String?>? queryParams,
  }) async {
    return _send('GET', path, queryParams: queryParams);
  }

  Future<Map<String, dynamic>> post(
    String path, {
    Map<String, dynamic>? body,
  }) async {
    return _send('POST', path, body: body);
  }

  Future<Map<String, dynamic>> patch(
    String path, {
    Map<String, dynamic>? body,
  }) async {
    return _send('PATCH', path, body: body);
  }

  Future<Map<String, dynamic>> delete(
    String path,
  ) async {
    return _send('DELETE', path);
  }

  Future<Map<String, dynamic>> _send(
    String method,
    String path, {
    Map<String, dynamic>? body,
    Map<String, String?>? queryParams,
  }) async {
    final session = await sessionStore.loadSession();
    final headers = <String, String>{
      'Content-Type': 'application/json',
      if (session != null && session.accessToken.isNotEmpty)
        'Authorization': 'Bearer ${session.accessToken}',
    };

    final cleanBase = baseUrl.endsWith('/') ? baseUrl.substring(0, baseUrl.length - 1) : baseUrl;
    final resolvedPath = path.startsWith('/') ? path : '/$path';

    final uri = Uri.parse('$cleanBase$resolvedPath').replace(
      queryParameters: queryParams == null
          ? null
          : <String, String>{
              for (final entry in queryParams.entries)
                if (entry.value != null && entry.value!.isNotEmpty)
                  entry.key: entry.value!,
            },
    );

    try {
      http.Response response;
      if (method == 'GET') {
        response = await http.get(uri, headers: headers).timeout(const Duration(seconds: 15));
      } else if (method == 'POST') {
        response = await http
            .post(
              uri,
              headers: headers,
              body: body == null ? null : jsonEncode(body),
            )
            .timeout(const Duration(seconds: 15));
      } else if (method == 'PATCH') {
        response = await http
            .patch(
              uri,
              headers: headers,
              body: body == null ? null : jsonEncode(body),
            )
            .timeout(const Duration(seconds: 15));
      } else if (method == 'DELETE') {
        response = await http.delete(uri, headers: headers).timeout(const Duration(seconds: 15));
      } else {
        throw UnsupportedError('Unsupported HTTP method: $method');
      }

      final dynamic decoded = response.body.isEmpty ? {} : jsonDecode(response.body);
      if (decoded is! Map) {
        throw const MobileApiException(
          kind: MobileApiErrorKind.malformedResponse,
          message: 'The server returned a response shape that the app could not decode.',
        );
      }

      final mapped = Map<String, dynamic>.from(decoded);
      if (response.statusCode == 401) {
        throw MobileApiException(
          kind: MobileApiErrorKind.authentication,
          statusCode: 401,
          message: mapped['error']?['message']?.toString() ?? 'Authentication required.',
        );
      }
      if (response.statusCode == 403) {
        throw MobileApiException(
          kind: MobileApiErrorKind.authorization,
          statusCode: 403,
          message: mapped['error']?['message']?.toString() ?? 'Not authorized.',
        );
      }
      if (response.statusCode == 404) {
        throw MobileApiException(
          kind: MobileApiErrorKind.notFound,
          statusCode: 404,
          message: mapped['error']?['message']?.toString() ?? 'Resource not found.',
        );
      }
      if (response.statusCode >= 500) {
        throw MobileApiException(
          kind: MobileApiErrorKind.server,
          statusCode: response.statusCode,
          message: mapped['error']?['message']?.toString() ?? 'The server encountered an error.',
        );
      }

      return mapped;
    } on MobileApiException {
      rethrow;
    } on TimeoutException {
      throw const MobileApiException(
        kind: MobileApiErrorKind.timeout,
        message: 'The request timed out. Please try again.',
      );
    } on FormatException {
      throw const MobileApiException(
        kind: MobileApiErrorKind.malformedResponse,
        message: 'The server response was malformed.',
      );
    } on http.ClientException {
      throw const MobileApiException(
        kind: MobileApiErrorKind.network,
        message: 'No network connection. Please try again.',
      );
    } catch (error) {
      throw MobileApiException(
        kind: MobileApiErrorKind.unknown,
        message: error.toString(),
      );
    }
  }
}

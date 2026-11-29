import 'dart:convert';
import 'package:shared_preferences/shared_preferences.dart';
import '../models/auth_models.dart';

/// مدير جلسة المستخدم وحالة المصادقة الحالية (Singleton) مع الحفظ الدائم بالجهاز
class AuthSession {
  static final AuthSession instance = AuthSession._internal();
  AuthSession._internal();

  static const String _tokenKey = 'auth_token';
  static const String _userKey = 'auth_user';

  AuthUser? _currentUser;
  String? _token;
  bool _isInitialized = false;

  bool get isAuthenticated => _currentUser != null && _token != null;
  bool get isGuest => !isAuthenticated;

  AuthUser? get currentUser => _currentUser;
  String? get token => _token;
  bool get isInitialized => _isInitialized;

  /// تهيئة واسترجاع الجلسة المحفوظة عند إقلاع التطبيق
  Future<void> init() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final savedToken = prefs.getString(_tokenKey);
      final savedUserJson = prefs.getString(_userKey);

      if (savedToken != null &&
          savedToken.isNotEmpty &&
          savedUserJson != null &&
          savedUserJson.isNotEmpty) {
        final Map<String, dynamic> userMap = jsonDecode(savedUserJson);
        _currentUser = AuthUser.fromJson(userMap);
        _token = savedToken;
      }
    } catch (_) {
      // في حالة حدوث أي تعذر في القراءة نبدأ الجلسة كضيف بأمان
    } finally {
      _isInitialized = true;
    }
  }

  /// تعيين الجلسة وتخزينها دائمياً على ذاكرة الهاتف
  Future<void> setAuthenticated(AuthUser user, String token) async {
    _currentUser = user;
    _token = token;

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_tokenKey, token);
      await prefs.setString(_userKey, jsonEncode(user.toJson()));
    } catch (_) {}
  }

  /// تحديث بيانات المستخدم الحالي مع حفظ التغييرات دائمياً
  Future<void> updateUser(AuthUser updatedUser) async {
    _currentUser = updatedUser;

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_userKey, jsonEncode(updatedUser.toJson()));
    } catch (_) {}
  }

  /// تسجيل الخروج وحذف البيانات المحفوظة من الجهاز
  Future<void> logout() async {
    _currentUser = null;
    _token = null;

    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.remove(_tokenKey);
      await prefs.remove(_userKey);
    } catch (_) {}
  }
}

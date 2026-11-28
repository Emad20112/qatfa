import '../models/auth_models.dart';

/// مدير جلسة المستخدم وحالة المصادقة الحالية (Singleton)
class AuthSession {
  static final AuthSession instance = AuthSession._internal();
  AuthSession._internal();

  AuthUser? _currentUser;
  String? _token;

  bool get isAuthenticated => _currentUser != null && _token != null;
  bool get isGuest => !isAuthenticated;

  AuthUser? get currentUser => _currentUser;
  String? get token => _token;

  void setAuthenticated(AuthUser user, String token) {
    _currentUser = user;
    _token = token;
  }

  void logout() {
    _currentUser = null;
    _token = null;
  }
}

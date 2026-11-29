import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// طبقة تخزين آمن للجلسة فوق Flutter Secure Storage:
/// - Android: EncryptedSharedPreferences (مفاتيح مُدارة عبر Android Keystore).
/// - iOS/macOS: Keychain مع أول فتح للجهاز وغير مزامن مع iCloud.
///
/// لا تُستخدم SharedPreferences هنا إطلاقاً لأنها تخزّن النص صراحةً.
class SecureSessionStore {
  SecureSessionStore({FlutterSecureStorage? storage})
    : _storage = storage ?? _defaultStorage();

  static const String _tokensKey = 'qatfa.session.tokens.v1';
  static const String _userKey = 'qatfa.session.user.v1';

  final FlutterSecureStorage _storage;

  static FlutterSecureStorage _defaultStorage() {
    return const FlutterSecureStorage(
      // Android: تشفير AES-GCM مع حماية المفاتيح عبر Android Keystore.
      aOptions: AndroidOptions(resetOnError: true),
      // iOS/macOS: Keychain متاح بعد أول فتح للجهاز، وغير متزامن مع iCloud
      // (منع انتشار بيانات الجلسة عبر الأجهزة/النسخ الاحتياطي).
      iOptions: IOSOptions(
        accessibility: KeychainAccessibility.first_unlock_this_device,
        synchronizable: false,
      ),
      mOptions: MacOsOptions(
        accessibility: KeychainAccessibility.first_unlock_this_device,
        synchronizable: false,
      ),
      wOptions: WindowsOptions(),
    );
  }

  Future<AuthTokensBlob?> readTokens() async {
    try {
      return await _storage.read(key: _tokensKey);
    } catch (e) {
      debugPrint('[SecureSessionStore] تعذر قراءة الجلسة: ${e.runtimeType}');
      return null;
    }
  }

  Future<bool> writeTokens(String encodedTokens) async {
    try {
      await _storage.write(key: _tokensKey, value: encodedTokens);
      return true;
    } catch (e) {
      debugPrint('[SecureSessionStore] تعذر حفظ الجلسة: ${e.runtimeType}');
      return false;
    }
  }

  Future<String?> readUser() async {
    try {
      return await _storage.read(key: _userKey);
    } catch (e) {
      debugPrint('[SecureSessionStore] تعذر قراءة المستخدم: ${e.runtimeType}');
      return null;
    }
  }

  Future<bool> writeUser(String encodedUser) async {
    try {
      await _storage.write(key: _userKey, value: encodedUser);
      return true;
    } catch (e) {
      debugPrint('[SecureSessionStore] تعذر حفظ المستخدم: ${e.runtimeType}');
      return false;
    }
  }

  /// حذف كل بيانات الجلسة (يُستدعى عند تسجيل الخروج أو إبطال الجلسة).
  Future<void> clear() async {
    for (final key in [_tokensKey, _userKey]) {
      try {
        await _storage.delete(key: key);
      } catch (e) {
        debugPrint('[SecureSessionStore] تعذر حذف $key: ${e.runtimeType}');
      }
    }
  }
}

/// اسم بديل مقروء لنوع القيمة المخزنة (نص JSON مُشفَّر)
typedef AuthTokensBlob = String;

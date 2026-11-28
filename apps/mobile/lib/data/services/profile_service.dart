import '../../domain/models/profile_models.dart';
import 'auth_session.dart';

/// خدمة إدارة بيانات الملف الشخصي وإعدادات الحساب
class ProfileService {
  static const UserProfile guestProfile = UserProfile(
    id: 'guest',
    fullName: 'ضيف قطفة',
    phoneNumber: '',
    governorate: 'صنعاء',
    storeName: '',
    isVerified: false,
    rating: 5.0,
    activeRole: AccountRole.buyer,
    successfulInquiriesCount: 0,
    activeBookingsCount: 0,
    favoriteDropsCount: 0,
    unreadNotificationsCount: 0,
    muteReviewNotifications: false,
    pushNewDropsEnabled: true,
    favoriteMarkets: [],
    isGuest: true,
  );

  UserProfile _profile = guestProfile;

  Future<UserProfile> fetchProfile() async {
    final session = AuthSession.instance;
    if (session.isAuthenticated && session.currentUser != null) {
      final user = session.currentUser!;
      if (_profile.isGuest || _profile.id != user.id) {
        _profile = UserProfile(
          id: user.id,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber,
          governorate: 'صنعاء',
          storeName: user.isSeller ? 'مفرش القات المختار' : '',
          isVerified: user.isActive,
          rating: 5.0,
          activeRole: user.isSeller ? AccountRole.seller : AccountRole.buyer,
          successfulInquiriesCount: 0,
          activeBookingsCount: 0,
          favoriteDropsCount: 0,
          unreadNotificationsCount: 0,
          isGuest: false,
        );
      }
    } else {
      if (!_profile.isGuest) {
        _profile = guestProfile;
      }
    }
    return _profile;
  }

  Future<UserProfile> updateProfile(UserProfile updated) async {
    _profile = updated;
    return _profile;
  }

  void resetToGuest() {
    _profile = guestProfile;
  }
}

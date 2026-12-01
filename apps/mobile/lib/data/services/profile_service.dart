import '../../domain/models/profile_models.dart';
import 'auth_session.dart';
import 'bookings_service.dart';

/// خدمة إدارة بيانات الملف الشخصي وإعدادات الحساب
class ProfileService {
  final BookingsService _bookingsService;

  ProfileService({BookingsService? bookingsService})
    : _bookingsService = bookingsService ?? BookingsService();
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
      final expectedRole = user.isSeller
          ? AccountRole.seller
          : AccountRole.buyer;
      final activeCount = await _bookingsService.fetchActiveBookingsCount();
      if (_profile.isGuest ||
          _profile.id != user.id ||
          _profile.activeRole != expectedRole ||
          _profile.activeBookingsCount != activeCount) {
        _profile = UserProfile(
          id: user.id,
          fullName: user.fullName,
          phoneNumber: user.phoneNumber,
          governorate: user.governorate ?? 'صنعاء',
          storeName:
              user.storeName ?? (user.isSeller ? 'مفرش القات المختار' : ''),
          isVerified: user.isActive,
          rating: 5.0,
          activeRole: expectedRole,
          successfulInquiriesCount: 0,
          activeBookingsCount: activeCount,
          favoriteDropsCount: 0,
          unreadNotificationsCount: 0,
          isGuest: false,
        );
      }
    } else {
      _profile = guestProfile;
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

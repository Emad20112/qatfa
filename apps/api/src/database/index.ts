import { User } from "./entities/user.entity";
import { Store } from "./entities/store.entity";
import { Product } from "./entities/product.entity";
import { Governorate } from "./entities/governorate.entity";
import { District } from "./entities/district.entity";
import { Market } from "./entities/market.entity";
import { Review } from "./entities/review.entity";
import { Report } from "./entities/report.entity";
import { LeadClick } from "./entities/lead-click.entity";
import { AppVersion } from "./entities/app-version.entity";
import { UserSession } from "./entities/user-session.entity";
import { StoreFollower } from "./entities/store-follower.entity";
import { Favorite } from "./entities/favorite.entity";
import { BookingRequest } from "./entities/booking-request.entity";
import { ProductView } from "./entities/product-view.entity";
import { ProductViewDaily } from "./entities/product-view-daily.entity";
import { Notification } from "./entities/notification.entity";
import { Offer } from "./entities/offer.entity";
import { ProductMedia } from "./entities/product-media.entity";

import { BOOKING_CONTACT_PREFS } from "./entities/booking-request.entity";

export const AllEntities = [
  User,
  Store,
  Product,
  Governorate,
  District,
  Market,
  Review,
  Report,
  LeadClick,
  AppVersion,
  UserSession,
  StoreFollower,
  Favorite,
  BookingRequest,
  ProductView,
  ProductViewDaily,
  Notification,
  Offer,
  ProductMedia,
];

/**
 * قيم `contact_pref` المعتمدة في طلبات الحجز — نقطة تعريف واحدة يستخدمها
 * الـ DTO واختبارات العقد.
 */
export const AllowedBookingContactPrefs = BOOKING_CONTACT_PREFS;

export * from "./entities/user.entity";
export * from "./entities/store.entity";
export * from "./entities/product.entity";
export * from "./entities/governorate.entity";
export * from "./entities/district.entity";
export * from "./entities/market.entity";
export * from "./entities/review.entity";
export * from "./entities/report.entity";
export * from "./entities/lead-click.entity";
export * from "./entities/app-version.entity";
export * from "./entities/user-session.entity";
export * from "./entities/store-follower.entity";
export * from "./entities/favorite.entity";
export * from "./entities/booking-request.entity";
export * from "./entities/product-view.entity";
export * from "./entities/product-view-daily.entity";
export * from "./entities/notification.entity";
export * from "./entities/offer.entity";
export * from "./entities/product-media.entity";

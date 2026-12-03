// أدوار المستخدمين
export enum UserRole {
  GUEST = "GUEST",
  CUSTOMER = "CUSTOMER",
  SELLER = "SELLER",
  MODERATOR = "MODERATOR",
  ADMIN = "ADMIN",
}

// عملات البيع المعتمدة في اليمن
export enum Currency {
  YER_OLD = "YER_OLD", // طبعة صنعاء والمحافظات الشمالية
  YER_NEW = "YER_NEW", // طبعة عدن والمحافظات الجنوبية
}

// وحدات قياس وبيع القات
export enum PriceUnit {
  HABBAH = "حبة",
  QABDAH = "قبضة",
  QILADAH = "قلايد",
  KEES = "كيس",
  KILO = "كيلو",
}

// تصنيفات جودة القات
export enum QualityGrade {
  RUOOS = "رووس",
  WASAT = "وسط",
  QATAF = "قطاف",
  DARIJ = "دارج",
}

// حالة المخزون وتوفر العرض
export enum StockStatus {
  AVAILABLE = "AVAILABLE",
  LOW_STOCK = "LOW_STOCK",
  SOLD_OUT = "SOLD_OUT",
}

export type VideoPlanTier = "FREE" | "PAID";
export type ProductMediaType = "VIDEO";
export type ProductMediaStatus =
  | "PENDING_UPLOAD"
  | "UPLOADED"
  | "VALIDATING"
  | "READY"
  | "FAILED";

export interface ProductVideoSummary {
  id: string;
  url: string;
  thumbnailUrl?: string | null;
  durationMs: number;
  sizeBytes: number;
  mimeType: string;
  width?: number | null;
  height?: number | null;
}

export type OfferTargetType = "EXISTING_PRODUCT" | "NEW_PRODUCT";
export type OfferType = "VIP" | "STANDARD";
export type OfferStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED";

export interface OfferProductSummary {
  id?: string | null;
  title: string;
  qatType: string;
  qualityGrade?: QualityGrade | string;
  images?: string[];
  /** السعر الأساسي للمنتج قبل العرض — يُعرض مشطوباً بجانب سعر العرض */
  basePrice?: number;
  harvestRegion?: string | null;
  harvestTime?: string | null;
  stockStatus?: StockStatus | string;
}

export interface PublicOffer {
  id: string;
  productId?: string | null;
  offerType: OfferType;
  offerText: string;
  originalPrice: number;
  offerPrice: number;
  currency: Currency | string;
  priceUnit: PriceUnit | string;
  images: string[];
  status?: OfferStatus;
  startsAt: string;
  expiresAt: string | null;
  createdAt?: string;
  product: OfferProductSummary | null;
  store: {
    id: string;
    storeName: string;
    slug?: string;
    stallNumber?: string | null;
    stallLandmark?: string | null;
    marketName?: string | null;
    isVerifiedBadge?: boolean;
    isOpenNow?: boolean | null;
    averageRating?: number | null;
  } | null;
}

export interface SellerOffer extends Omit<PublicOffer, "product" | "store"> {
  targetType: OfferTargetType;
  productId: string | null;
  createdProductId: string | null;
  newProduct?: Record<string, unknown> | null;
  status: OfferStatus;
  adminNotes?: string | null;
  submittedAt: string;
  product?: OfferProductSummary | null;
  storeName?: string | null;
  sellerName?: string | null;
  sellerPhone?: string | null;
}

// طبيعة التحديث لنظام الموبايل (ميثاق docs/24 و docs/27)
export enum AppUpdateType {
  OPTIONAL = "OPTIONAL", // تحديث مرن
  FORCE = "FORCE", // تحديث إلزامي لا يمكن تخطيه
  PATCH = "PATCH", // رقعة كود برمجية هوائية
}

// مصدر تثبيت التطبيق
export enum InstallerStore {
  GOOGLE_PLAY = "google_play",
  TELEGRAM = "telegram",
  WEBSITE = "website",
  HUAWEI_APPGALLERY = "huawei_appgallery",
  UNKNOWN = "unknown",
}

// معايير الترقيم بالمؤشر (Cursor Pagination Meta)
export interface CursorPaginationMeta {
  nextCursor: string | null;
  hasMore: boolean;
  limit: number;
}

// هيكل تفاصيل الخطأ القياسي
export interface ApiErrorDetail {
  code: string;
  details?: string[] | any;
}

// هيكل استجابة الواجهة البرمجية الموحد
export interface ApiResponse<T = any> {
  success: boolean;
  statusCode: number;
  message: string;
  data: T;
  meta?: {
    page?: number;
    limit?: number;
    totalItems?: number;
    totalPages?: number;
  } | null;
  pagination?: CursorPaginationMeta | null;
  error?: string | ApiErrorDetail | null;
}

// تصنيف مطابقة الميزانية في البحث العكسي
export enum BudgetMatchType {
  EXACT_MATCH = "EXACT_MATCH",
  NEAR_MATCH_CHEAPER = "NEAR_MATCH_CHEAPER",
  NEAR_MATCH_STRETCHED = "NEAR_MATCH_STRETCHED",
}

// بطاقة عرض القطفة اليومية الرشيقة لموجز فلاتر (Slim Product Card)
export interface ProductCardSlim {
  id: string;
  storeId: string;
  title: string;
  qatType: string;
  qualityGrade: QualityGrade;
  price: number;
  /** السعر الأصلي قبل العرض عند وجود عرض معتمد وساري */
  originalPrice?: number;
  /** معرف العرض المعتمد المرتبط بالمنتج */
  offerId?: string;
  /** نوع العرض المعتمد */
  offerType?: "VIP" | "STANDARD";
  currency: Currency;
  priceUnit: PriceUnit;
  stockStatus: StockStatus;
  stockQuantity: number;
  harvestRegion?: string;
  harvestTime?: string;
  primaryImage?: string;
  images: string[];
  blurHash?: string;
  video?: ProductVideoSummary | null;
  dropDate: string;
  createdAt: string;
  publishedTimeAgo?: string;
  store: {
    id: string;
    storeName: string;
    slug?: string;
    stallNumber?: string;
    stallLandmark?: string;
    isVerifiedPhone: boolean;
    isVerifiedBadge: boolean;
    isOpenNow: boolean;
    phoneCall?: string;
    phoneWhatsapp?: string;
    averageRating: number;
    marketName?: string;
    distanceMeters?: number;
  };
  budgetMatch?: {
    targetBudget: number;
    priceDelta: number;
    signedDelta: number;
    deltaText: string;
    matchType: BudgetMatchType;
    badgeColor: string;
  };
}

// بيانات فحص إصدار التطبيق والتحديث المستمر
export interface AppVersionCheckResult {
  latestVersion: string;
  latestBuildNumber: number;
  minSupportedVersion: string;
  minSupportedBuildNumber: number;
  updateType: AppUpdateType;
  title: string;
  releaseNotes: string;
  downloadUrl: string;
  apkSizeInBytes: number;
  sha256: string;
  telegramChannelUrl: string;
  telegramPostUrl: string;
  playStoreUrl: string;
  showTelegramOption: boolean;
}


// إحداثيات نقطة مضلع حدود السوق الجغرافية [longitude, latitude]
export type GeoBoundaryPoint = [number, number];

// بيانات المفرش الخفيفة للعرض على خريطة السوق التفاعلية (<15KB)
export interface MarketMapStallDto {
  id: string;
  sellerName: string;
  stallNumber: string;
  stallLandmark: string;
  marketId: number;
  dropTitle?: string;
  price?: number;
  unit?: string;
  phoneCall?: string;
  phoneWhatsapp?: string;
  averageRating: number;
  isVerifiedBadge: boolean;
  isOpenNow: boolean;
  isAvailable: boolean;
  latitude: number;
  longitude: number;
  primaryImage?: string;
}

// استجابة مسار خريطة السوق GET /geo/markets/:id/map
export interface MarketMapResponse {
  market: {
    id: number;
    nameAr: string;
    nameEn?: string;
    centerLatitude: number;
    centerLongitude: number;
    boundaryPolygon: GeoBoundaryPoint[];
  };
  stalls: MarketMapStallDto[];
  generatedAt: string;
}

// طلب حفظ موقع المفرش POST /stores/me/location
export interface SaveStoreLocationDto {
  marketId?: number;
  latitude: number;
  longitude: number;
  stallNumber: string;
  stallLandmark: string;
}

import {
  IsBoolean,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  IsUrl,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { AppUpdateType, Currency, StockStatus, UserRole } from "@qatfa/shared-types";

// ==================== Verifications ====================

export class UpdateVerificationDto {
  @ApiProperty({
    enum: ["APPROVE", "REJECT", "RE_REVIEW", "REQUEST_INFO"],
    description: "الإجراء المتخذ على طلب التوثيق",
  })
  @IsNotEmpty({ message: "الإجراء مطلوب" })
  @IsIn(["APPROVE", "REJECT", "RE_REVIEW", "REQUEST_INFO"], {
    message: "الإجراء يجب أن يكون أحد الخيارات: APPROVE, REJECT, RE_REVIEW, REQUEST_INFO",
  })
  action: "APPROVE" | "REJECT" | "RE_REVIEW" | "REQUEST_INFO";

  @ApiPropertyOptional({ description: "ملاحظات المراجع على الطلب" })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: "الملاحظات لا تتجاوز 500 حرف" })
  notes?: string;
}

export class VerificationsQueryDto {
  @ApiPropertyOptional({ description: "بحث بالاسم أو الرقم" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بحالة الطلب" })
  @IsOptional()
  @IsString()
  status?: string;

  @ApiPropertyOptional({ description: "نوع الطلب (توثيق تاجر / توثيق سوق)" })
  @IsOptional()
  @IsString()
  type?: string;

  @ApiPropertyOptional({ description: "رقم الصفحة", default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  page?: number = 1;

  @ApiPropertyOptional({ description: "عدد العناصر", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number = 20;
}

// ==================== Users ====================

export class UpdateUserDto {
  @ApiPropertyOptional({ description: "حالة تفعيل الحساب" })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;

  @ApiPropertyOptional({ enum: UserRole, description: "دور المستخدم في المنصة" })
  @IsOptional()
  @IsEnum(UserRole, { message: "الدور المحدد غير صالح" })
  role?: UserRole;

  @ApiPropertyOptional({ description: "الاسم الكامل للمستخدم" })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم لا يتجاوز 100 حرف" })
  fullName?: string;
}

export class UsersQueryDto {
  @ApiPropertyOptional({ description: "بحث باسم المستخدم أو هاتفه" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بالدور" })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({ description: "تصفية بحالة الحساب" })
  @IsOptional()
  @IsString()
  status?: string;
}

// ==================== Sellers ====================

export class UpdateSellerDto {
  @ApiPropertyOptional({ description: "شارة التوثيق المعتمدة" })
  @IsOptional()
  @IsBoolean()
  isVerifiedBadge?: boolean;

  @ApiPropertyOptional({ description: "حالة فتح المفرش الآن" })
  @IsOptional()
  @IsBoolean()
  isOpenNow?: boolean;

  @ApiPropertyOptional({ description: "رقم المفرش" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  stallNumber?: string;

  @ApiPropertyOptional({ description: "معلم المفرش في السوق" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  stallLandmark?: string;
}

export class SellersQueryDto {
  @ApiPropertyOptional({ description: "بحث باسم التاجر أو المفرش" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بحالة التوثيق (true/false)" })
  @IsOptional()
  @IsString()
  verified?: string;
}

// ==================== Geo / Governorates / Markets ====================

export class CreateGovernorateDto {
  @ApiProperty({ description: "اسم المحافظة بالعربية" })
  @IsNotEmpty({ message: "اسم المحافظة بالعربية مطلوب" })
  @IsString()
  @MaxLength(100)
  nameAr: string;

  @ApiPropertyOptional({ description: "اسم المحافظة بالإنجليزية" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  nameEn?: string;

  @ApiProperty({ enum: Currency, description: "العملة الافتراضية للمحافظة" })
  @IsNotEmpty({ message: "العملة الافتراضية مطلوبة" })
  @IsEnum(Currency, { message: "العملة غير صالحة" })
  defaultCurrency: Currency;
}

export class CreateMarketDto {
  @ApiProperty({ description: "معرف المديرية التابع لها السوق" })
  @IsNotEmpty({ message: "معرف المديرية مطلوب" })
  @Type(() => Number)
  @IsInt()
  districtId: number;

  @ApiProperty({ description: "اسم السوق بالعربية" })
  @IsNotEmpty({ message: "اسم السوق مطلوب" })
  @IsString()
  @MaxLength(120)
  nameAr: string;

  @ApiPropertyOptional({ description: "اسم السوق بالإنجليزية" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  nameEn?: string;

  @ApiPropertyOptional({ description: "خط العرض" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerLatitude?: number;

  @ApiPropertyOptional({ description: "خط الطول" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  centerLongitude?: number;
}

export class ToggleMarketDto {
  @ApiProperty({ description: "حالة نشاط السوق" })
  @IsNotEmpty({ message: "حالة النشاط مطلوبة" })
  @IsBoolean()
  isActive: boolean;
}

// ==================== Bookings ====================

export class UpdateBookingDto {
  @ApiPropertyOptional({
    enum: ["SEEN", "WITHDRAWN"],
    description:
      "حالة طلب الحجز. لا توجد حالات «مكتمل/مؤكد» في المنصة — الحالات الحقيقية SENT/SEEN/EXPIRED/WITHDRAWN فقط.",
  })
  @IsOptional()
  @IsIn(["SEEN", "WITHDRAWN"], {
    message: "الحالة يجب أن تكون SEEN أو WITHDRAWN",
  })
  bookingStatus?: "SEEN" | "WITHDRAWN";

  @ApiPropertyOptional({ enum: StockStatus, description: "حالة توفر المخزون" })
  @IsOptional()
  @IsEnum(StockStatus)
  stockStatus?: StockStatus;
}

export class BookingsQueryDto {
  @ApiPropertyOptional({ description: "بحث برقم الحجز أو اسم العميل" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بحالة الحجز" })
  @IsOptional()
  @IsString()
  status?: string;
}

// ==================== Reports ====================

export class ModerateReportDto {
  @ApiProperty({
    enum: [
      "START_REVIEW",
      "HIDE_OFFER",
      "WARN_SELLER",
      "BAN_SELLER",
      "DISMISS",
      "RESOLVE",
    ],
    description: "إجراء المشرف على البلاغ",
  })
  @IsNotEmpty({ message: "إجراء الإشراف مطلوب" })
  @IsIn([
    "START_REVIEW",
    "HIDE_OFFER",
    "WARN_SELLER",
    "BAN_SELLER",
    "DISMISS",
    "RESOLVE",
  ])
  action:
    | "START_REVIEW"
    | "HIDE_OFFER"
    | "WARN_SELLER"
    | "BAN_SELLER"
    | "DISMISS"
    | "RESOLVE";

  @ApiPropertyOptional({ description: "ملاحظات الإشراف" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  notes?: string;
}

export class ReportsQueryDto {
  @ApiPropertyOptional({ description: "بحث في البلاغات" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "حالة البلاغ (OPEN / IN_PROGRESS / CLOSED)" })
  @IsOptional()
  @IsString()
  status?: string;
}

// ==================== Settings ====================

export class UpdateSettingsDto {
  @ApiPropertyOptional({ description: "أحدث إصدار للتطبيق" })
  @IsOptional()
  @IsString()
  latestVersion?: string;

  @ApiPropertyOptional({ description: "رقم أحدث بناء" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  latestBuildNumber?: number;

  @ApiPropertyOptional({ description: "أدنى إصدار مدعوم للتطبيق" })
  @IsOptional()
  @IsString()
  minSupportedVersion?: string;

  @ApiPropertyOptional({ description: "رقم أدنى بناء مدعوم" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  minSupportedBuildNumber?: number;

  @ApiPropertyOptional({ enum: AppUpdateType, description: "طبيعة التحديث" })
  @IsOptional()
  @IsEnum(AppUpdateType)
  updateType?: AppUpdateType;

  @ApiPropertyOptional({ description: "رابط تنزيل التحديث APK" })
  @IsOptional()
  @IsString()
  downloadUrl?: string;

  @ApiPropertyOptional({ description: "رابط قناة تيليجرام" })
  @IsOptional()
  @IsString()
  telegramChannelUrl?: string;

  @ApiPropertyOptional({ description: "سجل تغييرات الإصدار" })
  @IsOptional()
  @IsString()
  releaseNotes?: string;
}

// ==================== Broadcast Notifications ====================

export class SendBroadcastDto {
  @ApiProperty({ description: "عنوان الإشعار العام" })
  @IsNotEmpty({ message: "عنوان الإشعار مطلوب" })
  @IsString()
  @MaxLength(120)
  title: string;

  @ApiProperty({ description: "نص الرسالة" })
  @IsNotEmpty({ message: "نص الرسالة مطلوب" })
  @IsString()
  @MaxLength(500)
  body: string;

  @ApiProperty({
    enum: ["ALL", "CUSTOMERS", "SELLERS", "GOVERNORATE"],
    description: "الجمهور المستهدف",
  })
  @IsNotEmpty({ message: "الجمهور المستهدف مطلوب" })
  @IsIn(["ALL", "CUSTOMERS", "SELLERS", "GOVERNORATE"])
  audience: "ALL" | "CUSTOMERS" | "SELLERS" | "GOVERNORATE";

  @ApiPropertyOptional({ description: "رابط داخلي في التطبيق (Deep Link)" })
  @IsOptional()
  @IsString()
  deepLink?: string;
}

// ==================== Audit Logs & Support ====================

export class AuditLogsQueryDto {
  @ApiPropertyOptional({ description: "بحث في سجل العمليات" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بنوع الشارة" })
  @IsOptional()
  @IsString()
  badge?: string;
}

export class SupportTicketsQueryDto {
  @ApiPropertyOptional({ description: "بحث في تذاكر الدعم" })
  @IsOptional()
  @IsString()
  search?: string;

  @ApiPropertyOptional({ description: "تصفية بحالة التذكرة (OPEN / IN_PROGRESS / RESOLVED)" })
  @IsOptional()
  @IsString()
  status?: string;
}

export class UpdateSupportTicketDto {
  @ApiPropertyOptional({
    enum: ["OPEN", "IN_PROGRESS", "RESOLVED"],
    description: "حالة تذكرة الدعم",
  })
  @IsOptional()
  @IsIn(["OPEN", "IN_PROGRESS", "RESOLVED"])
  status?: "OPEN" | "IN_PROGRESS" | "RESOLVED";

  @ApiPropertyOptional({ description: "رد الإدارة على التذكرة" })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reply?: string;
}

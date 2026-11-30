import {
  IsBoolean,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  MinLength,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateStoreDto {
  @ApiProperty({ description: "اسم المتجر أو مفرش المقاوتي" })
  @IsNotEmpty({ message: "اسم المتجر مطلوب" })
  @IsString()
  @MinLength(3, { message: "اسم المتجر يجب أن يكون 3 أحرف على الأقل" })
  @MaxLength(100, { message: "اسم المتجر لا يتجاوز 100 حرف" })
  storeName: string;

  @ApiPropertyOptional({ description: "نبذة تعريفية عن المتجر والمصدر" })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: "النبذة التعريفية لا تتجاوز 500 حرف" })
  bio?: string;

  @ApiPropertyOptional({ description: "معرف السوق الذي يقع فيه المفرش" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  marketId?: number;

  @ApiPropertyOptional({ description: "رقم المفرش أو البوابة" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  stallNumber?: string;

  @ApiPropertyOptional({ description: "معلم بارز للمفرش" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  stallLandmark?: string;

  @ApiPropertyOptional({ description: "خط العرض الجغرافي" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ description: "خط الطول الجغرافي" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ description: "رقم الاتصال المباشر" })
  @IsOptional()
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message: "يرجى إدخال رقم هاتف اتصال يمني صحيح",
  })
  phoneCall?: string;

  @ApiPropertyOptional({ description: "رقم واتساب للتواصل والطلب" })
  @IsOptional()
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message: "يرجى إدخال رقم واتساب يمني صحيح",
  })
  phoneWhatsapp?: string;
}

export class UpdateStoreDto {
  @ApiPropertyOptional({ description: "اسم المتجر" })
  @IsOptional()
  @IsString()
  @MinLength(3)
  @MaxLength(100)
  storeName?: string;

  @ApiPropertyOptional({ description: "نبذة عن المتجر" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  bio?: string;

  @ApiPropertyOptional({ description: "معرف السوق" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  marketId?: number;

  @ApiPropertyOptional({ description: "رقم المفرش" })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  stallNumber?: string;

  @ApiPropertyOptional({ description: "معلم المفرش" })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  stallLandmark?: string;

  @ApiPropertyOptional({ description: "خط العرض" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  latitude?: number;

  @ApiPropertyOptional({ description: "خط الطول" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  longitude?: number;

  @ApiPropertyOptional({ description: "رقم هاتف الاتصال" })
  @IsOptional()
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message: "يرجى إدخال رقم اتصال يمني صحيح",
  })
  phoneCall?: string;

  @ApiPropertyOptional({ description: "رقم واتساب" })
  @IsOptional()
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message: "يرجى إدخال رقم واتساب يمني صحيح",
  })
  phoneWhatsapp?: string;

  @ApiPropertyOptional({ description: "حالة فتح المتجر" })
  @IsOptional()
  @IsBoolean()
  isOpenNow?: boolean;
}

export class ToggleStoreStatusDto {
  @ApiProperty({ description: "حالة فتح المتجر (مفتوح / مغلق)" })
  @IsNotEmpty({ message: "حالة الفتح مطلوبة" })
  @IsBoolean({ message: "حالة الفتح يجب أن تكون قيمة منطقية (true/false)" })
  isOpen: boolean;
}

export class StoreQueryDto {
  @ApiPropertyOptional({ description: "معرف السوق" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  marketId?: number;

  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: "عدد العناصر", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class StoreProductsQueryDto {
  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: "عدد المنتجات لكل صفحة", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @ApiPropertyOptional({
    description: "تضمين المنتجات غير النشطة (للمالك فقط منطقياً — لا يكشف بيانات حساسة)",
    default: false,
  })
  @IsOptional()
  @Type(() => Boolean)
  @IsBoolean()
  includeInactive?: boolean = false;
}

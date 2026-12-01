import {
  IsIn,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type {
  BookingContactPref,
  BookingRequestStatus,
} from "../../../database/entities/booking-request.entity";

/**
 * إنشاء طلب حجز.
 *
 * ⚠️ لا يوجد `quantity` — ولا يجب أن يُضاف. لا سعر من العميل: السعر والوحدة
 * والنوع تُقرأ من المنتج (مصدر الحقيقة الوحيد).
 */
export class CreateBookingRequestDto {
  @ApiProperty({ description: "معرف المنتج (القطفة) المطلوب حجزها" })
  @IsNotEmpty({ message: "معرف المنتج مطلوب" })
  @IsUUID(undefined, { message: "معرف المنتج يجب أن يكون UUID صالحاً" })
  productId: string;

  @ApiPropertyOptional({
    description: "ملاحظة اختيارية للبائع (بلا كمية)",
    maxLength: 300,
  })
  @IsOptional()
  @IsString()
  @MaxLength(300, { message: "الملاحظة لا تتجاوز 300 حرف" })
  note?: string;

  @ApiProperty({
    enum: ["APP", "WHATSAPP", "SMS"],
    description: "قناة التواصل المفضلة",
    default: "APP",
  })
  @IsNotEmpty({ message: "قناة التواصل مطلوبة" })
  @IsIn(["APP", "WHATSAPP", "SMS"], {
    message: "قناة التواصل يجب أن تكون APP أو WHATSAPP أو SMS",
  })
  contactPref: BookingContactPref;
}

export class BookingRequestsQueryDto {
  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: "عدد العناصر لكل صفحة", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @ApiPropertyOptional({
    enum: ["SENT", "SEEN", "EXPIRED", "WITHDRAWN"],
    description: "تصفية حسب الحالة",
  })
  @IsOptional()
  @IsIn(["SENT", "SEEN", "EXPIRED", "WITHDRAWN"], {
    message: "حالة الطلب غير صالحة",
  })
  status?: BookingRequestStatus;
}

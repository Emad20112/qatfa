import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RecordProductViewDto {
  @ApiPropertyOptional({
    description: "معرّف المنتج (يُقرأ من المسار، ويُتحقق منه)",
  })
  @IsOptional()
  @IsUUID(undefined)
  productId?: string;
}

/**
 * تسجيل نقر/تواصل (Lead). يُفعّل جدول lead_clicks الميت سابقاً ويجعل إحصاءات
 * لوحة البائع حقيقية. لا يُخزَّن أي رقم هاتف أو هوية.
 */
export class CreateLeadDto {
  @ApiProperty({ description: "معرف المنتج إن كان النقر من بطاقة منتج" })
  @IsOptional()
  @IsUUID(undefined)
  productId?: string;

  @ApiProperty({ description: "معرف المتجر صاحب العرض" })
  @IsNotEmpty({ message: "معرف المتجر مطلوب" })
  @IsUUID(undefined, { message: "معرف المتجر يجب أن يكون UUID صالحاً" })
  storeId: string;

  @ApiProperty({
    enum: ["CALL", "WHATSAPP"],
    description: "نوع التواصل (اتصال هاتفي أو واتساب)",
  })
  @IsNotEmpty({ message: "نوع النقر مطلوب" })
  @IsIn(["CALL", "WHATSAPP"], {
    message: "نوع النقر يجب أن يكون CALL أو WHATSAPP",
  })
  clickType: "CALL" | "WHATSAPP";

  @ApiPropertyOptional({
    description: "مرجع خارجي اختياري للتتبع (بلا بيانات شخصية)",
  })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  source?: string;
}

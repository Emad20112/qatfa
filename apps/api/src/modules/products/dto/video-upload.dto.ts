import { IsBoolean, IsOptional, IsUUID } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateVideoUploadSessionDto {
  // ملاحظة أمنية: لا نقبل أي حدود مدة أو حجم أو مفاتيح تخزين من العميل.
  // يتم تحديد الخطة والحدود حصرياً من قاعدة البيانات وإعدادات الخادم.
  @ApiPropertyOptional({
    description: "تضمين رابط رفع للصورة المصغرة",
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  includeThumbnail?: boolean = true;
}

export class CompleteVideoUploadDto {
  @ApiProperty({
    description: "معرف جلسة الرفع الصادر من الخادم",
    example: "550e8400-e29b-41d4-a716-446655440000",
  })
  @IsUUID("4", { message: "معرف جلسة الرفع غير صالح" })
  uploadId: string;

  @ApiPropertyOptional({
    description: "هل تم رفع الصورة المصغرة إلى R2",
    default: true,
  })
  @IsOptional()
  @IsBoolean()
  hasThumbnail?: boolean = true;
}

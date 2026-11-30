import { IsInt, IsNotEmpty, IsNumber, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { Type } from "class-transformer";

/**
 * نموذج التحقق الصارم لإحداثيات المفرش ضمن النطاق الجغرافي للجمهورية اليمنية
 */
export class SaveStoreLocationDto {
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "معرف السوق يجب أن يكون رقماً صحيحاً" })
  marketId?: number;

  @Type(() => Number)
  @IsNumber({}, { message: "خط العرض يجب أن يكون قيمة رقمية صالحة" })
  @Min(12.0, { message: "خط العرض خارج النطاق الجغرافي لليمن (الحد الأدنى 12.0)" })
  @Max(19.0, { message: "خط العرض خارج النطاق الجغرافي لليمن (الحد الأقصى 19.0)" })
  latitude: number;

  @Type(() => Number)
  @IsNumber({}, { message: "خط الطول يجب أن يكون قيمة رقمية صالحة" })
  @Min(41.0, { message: "خط الطول خارج النطاق الجغرافي لليمن (الحد الأدنى 41.0)" })
  @Max(54.0, { message: "خط الطول خارج النطاق الجغرافي لليمن (الحد الأقصى 54.0)" })
  longitude: number;

  @IsString({ message: "رقم المفرش نص إلزامي" })
  @IsNotEmpty({ message: "حقل رقم المفرش (stallNumber) إلزامي" })
  @MaxLength(50, { message: "رقم المفرش طويل جداً" })
  stallNumber: string;

  @IsString({ message: "وصف المعلم البارز نص إلزامي" })
  @IsNotEmpty({ message: "حقل وصف المعلم البارز بالسوق (stallLandmark) إلزامي" })
  @MaxLength(255, { message: "وصف المعلم البارز طويل جداً" })
  stallLandmark: string;
}

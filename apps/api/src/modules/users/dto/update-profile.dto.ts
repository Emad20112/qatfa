import {
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class UpdateProfileDto {
  @ApiPropertyOptional({ description: "الاسم الكامل للمستخدم" })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @ApiPropertyOptional({ description: "رابط الصورة الشخصية" })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  avatarUrl?: string;

  @ApiPropertyOptional({ description: "معرف المحافظة" })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "معرف المحافظة يجب أن يكون رقماً صحيحاً" })
  governorateId?: number;

  @ApiPropertyOptional({ description: "رمز إشعارات Firebase Cloud Messaging (FCM)" })
  @IsOptional()
  @IsString()
  @MaxLength(300)
  fcmToken?: string;
}

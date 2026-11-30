import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class RefreshSessionDto {
  /**
   * الرمز السري متاح للموبايل فقط (في body)، أما لوحة الإدارة فتستخدم
   * HttpOnly Cookie على مسار admin/auth ولن يصل هذا الحقل منها.
   */
  @ApiPropertyOptional({ description: "رمز التجديد Refresh Token (لتطبيقات الموبايل)" })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;

  @ApiPropertyOptional({ description: "معرف الجهاز الفريد" })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;

  @ApiPropertyOptional({ description: "اسم الجهاز أو طرازه" })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceName?: string;
}

export class LogoutSessionDto {
  @ApiPropertyOptional({ description: "رمز التجديد المراد إبطاله" })
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;

  /** logout من كل الأجهزة يتطلب Access Token صالحاً */
  @ApiPropertyOptional({ description: "تحديد ما إذا كان الخروج من كافة الأجهزة" })
  @IsOptional()
  @IsString()
  all?: string;
}

export class RevokeSessionDto {
  @ApiProperty({ description: "معرف الجلسة المراد إبطالها" })
  @IsNotEmpty({ message: "معرّف الجلسة مطلوب" })
  @IsString()
  @MaxLength(64)
  sessionId: string;
}

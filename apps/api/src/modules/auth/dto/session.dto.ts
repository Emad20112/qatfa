import { IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class RefreshSessionDto {
  /**
   * الرمز السري متاح للموبايل فقط (في body)، أما لوحة الإدارة فتستخدم
   * HttpOnly Cookie على مسار admin/auth ولن يصل هذا الحقل منها.
   */
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceId?: string;

  @IsOptional()
  @IsString()
  @MaxLength(128)
  deviceName?: string;
}

export class LogoutSessionDto {
  @IsOptional()
  @IsString()
  @MaxLength(256)
  refreshToken?: string;

  /** logout من كل الأجهزة يتطلب Access Token صالحاً */
  @IsOptional()
  @IsString()
  all?: string;
}

export class RevokeSessionDto {
  @IsNotEmpty({ message: "معرّف الجلسة مطلوب" })
  @IsString()
  @MaxLength(64)
  sessionId: string;
}

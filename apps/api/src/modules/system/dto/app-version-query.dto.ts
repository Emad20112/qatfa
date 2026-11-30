import { IsOptional, IsString, MaxLength } from "class-validator";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class AppVersionQueryDto {
  @ApiPropertyOptional({ description: "منصة التطبيق (android / ios / windows / macos)", example: "android" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  platform?: string;

  @ApiPropertyOptional({ description: "الإصدار الحالي المثبت لدى المستخدم", example: "1.0.0" })
  @IsOptional()
  @IsString()
  @MaxLength(30)
  currentVersion?: string;

  @ApiPropertyOptional({ description: "رقم البناء الحالي", example: "1" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  buildNumber?: string;

  @ApiPropertyOptional({
    description: "متجر التثبيت المصدر (google_play / telegram / website / huawei_appgallery)",
    example: "telegram",
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  installerStore?: string;
}

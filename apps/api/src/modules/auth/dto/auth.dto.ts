import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

/**
 * المصادقة تعتمد حصراً على رقم الهاتف + رمز تحقق OTP.
 * لا يوجد اسم مستخدم ولا كلمة مرور — البيانات المطلوبة: الاسم الكامل + الهاتف.
 */
export class RequestOtpDto {
  @ApiProperty({
    description: "رقم هاتف يمني يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70",
    example: "+967771234567",
  })
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message:
      "يرجى إدخال رقم هاتف يمني صحيح (مثال: +967771234567 أو 771234567)",
  })
  phoneNumber: string;

  @ApiPropertyOptional({ description: "الاسم الكامل للمستخدم الجديد", example: "محمد علي الصنعاني" })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @ApiPropertyOptional({ description: "الدور المطلوب عند التسجيل لأول مرة (CUSTOMER / SELLER)", example: "CUSTOMER" })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({
    description:
      "نية الطلب: register لإنشاء حساب جديد (يُرفض إن كان الرقم مسجلاً)، أو login للدخول. حقل توافقي: غيابه = login.",
    example: "register",
    enum: ["login", "register"],
  })
  @IsOptional()
  @IsIn(["login", "register"], {
    message: "قيمة mode يجب أن تكون login أو register",
  })
  mode?: "login" | "register";
}

export class VerifyOtpDto {
  @ApiProperty({ description: "رقم الهاتف المسجل", example: "+967771234567" })
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  phoneNumber: string;

  @ApiProperty({ description: "رمز التحقق المكون من 4 أرقام", example: "1234" })
  @IsNotEmpty({ message: "رمز التحقق مطلوب" })
  @IsString()
  code: string;

  @ApiPropertyOptional({ description: "الاسم الكامل", example: "محمد علي الصنعاني" })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @ApiPropertyOptional({ description: "الدور المخصص", example: "CUSTOMER" })
  @IsOptional()
  @IsString()
  role?: string;
}

export class BypassOtpDto {
  @ApiProperty({
    description: "رقم هاتف يمني يبدأ بـ 77 أو 78 أو 73 أو 71 أو 70",
    example: "+967771234567",
  })
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message:
      "يرجى إدخال رقم هاتف يمني صحيح (مثال: +967771234567 أو 771234567)",
  })
  phoneNumber: string;

  @ApiPropertyOptional({ description: "الاسم الكامل للمستخدم الجديد", example: "محمد علي الصنعاني" })
  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @ApiPropertyOptional({ description: "الدور المطلوب عند التسجيل لأول مرة (CUSTOMER / SELLER)", example: "CUSTOMER" })
  @IsOptional()
  @IsString()
  role?: string;

  @ApiPropertyOptional({
    description:
      "نية الطلب: register لإنشاء حساب جديد (يُرفض إن كان الرقم مسجلاً)، أو login للدخول.",
    example: "login",
    enum: ["login", "register"],
  })
  @IsOptional()
  @IsIn(["login", "register"], {
    message: "قيمة mode يجب أن تكون login أو register",
  })
  mode?: "login" | "register";
}

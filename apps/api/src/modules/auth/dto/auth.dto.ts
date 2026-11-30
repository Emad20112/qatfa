import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

/**
 * المصادقة تعتمد حصراً على رقم الهاتف + رمز تحقق OTP.
 * لا يوجد اسم مستخدم ولا كلمة مرور — البيانات المطلوبة: الاسم الكامل + الهاتف.
 */
export class RequestOtpDto {
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message:
      "يرجى إدخال رقم هاتف يمني صحيح (مثال: +967771234567 أو 771234567)",
  })
  phoneNumber: string;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class VerifyOtpDto {
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  phoneNumber: string;

  @IsNotEmpty({ message: "رمز التحقق مطلوب" })
  @IsString()
  code: string;

  @IsOptional()
  @IsString()
  @MinLength(2, { message: "الاسم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم طويل جداً" })
  fullName?: string;

  @IsOptional()
  @IsString()
  role?: string;
}

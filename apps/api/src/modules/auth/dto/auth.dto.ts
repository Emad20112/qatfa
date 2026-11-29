import {
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from "class-validator";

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
  fullName?: string;

  @IsOptional()
  @IsString()
  username?: string;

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
  fullName?: string;

  @IsOptional()
  @IsString()
  username?: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class RegisterDto {
  @IsNotEmpty({ message: "الاسم الكامل مطلوب" })
  @IsString()
  @MinLength(2, { message: "الاسم الكامل يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(100, { message: "الاسم الكامل طويل جداً" })
  fullName: string;

  @IsNotEmpty({ message: "اسم المستخدم مطلوب" })
  @IsString()
  @Matches(/^[a-zA-Z0-9._\u0600-\u06FF]{3,30}$/, {
    message:
      "اسم المستخدم يجب أن يكون بين 3 و30 حرفاً بدون مسافات (أحرف أو أرقام أو . أو _)",
  })
  username: string;

  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message:
      "يرجى إدخال رقم هاتف يمني صحيح (مثال: +967771234567 أو 771234567)",
  })
  phoneNumber: string;

  @IsNotEmpty({ message: "كلمة المرور مطلوبة" })
  @IsString()
  @MinLength(6, { message: "كلمة المرور يجب أن تكون 6 خانات على الأقل" })
  @MaxLength(128, { message: "كلمة المرور طويلة جداً" })
  password: string;

  @IsOptional()
  @IsString()
  role?: string;
}

export class LoginDto {
  @IsNotEmpty({ message: "رقم الهاتف مطلوب" })
  @IsString()
  @Matches(/^(\+967)?(77|78|73|71|70)[0-9]{7}$/, {
    message:
      "يرجى إدخال رقم هاتف يمني صحيح (مثال: +967771234567 أو 771234567)",
  })
  phoneNumber: string;

  @IsNotEmpty({ message: "كلمة المرور مطلوبة" })
  @IsString()
  @MinLength(1, { message: "كلمة المرور مطلوبة" })
  @MaxLength(128, { message: "كلمة المرور طويلة جداً" })
  password: string;
}

import { IsNotEmpty, IsString, MaxLength, MinLength } from "class-validator";

export class AdminLoginDto {
  @IsString({ message: "اسم المستخدم يجب أن يكون نصاً" })
  @IsNotEmpty({ message: "اسم المستخدم مطلوب" })
  @MinLength(2, { message: "اسم المستخدم يجب أن يحتوي على حرفين على الأقل" })
  @MaxLength(50, { message: "اسم المستخدم طويل جداً" })
  username: string;

  @IsString({ message: "كلمة المرور يجب أن تكون نصاً" })
  @IsNotEmpty({ message: "كلمة المرور مطلوبة" })
  @MinLength(1, { message: "كلمة المرور مطلوبة" })
  @MaxLength(200)
  password: string;
}

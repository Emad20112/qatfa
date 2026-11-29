import { IsString, MaxLength, MinLength } from "class-validator";

export class AdminPasswordDto {
  @IsString()
  @MinLength(1, { message: "كلمة المرور مطلوبة" })
  @MaxLength(200)
  password: string;
}

import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";

export class CreateReportDto {
  @IsNotEmpty({ message: "نوع الهدف المبلغ عنه مطلوب" })
  @IsIn(["STORE", "PRODUCT", "SELLER"], {
    message: "نوع الهدف يجب أن يكون STORE أو PRODUCT أو SELLER",
  })
  targetType: "STORE" | "PRODUCT" | "SELLER";

  @IsNotEmpty({ message: "معرف الهدف مطلوب" })
  @IsString()
  targetId: string;

  @IsNotEmpty({ message: "سبب البلاغ مطلوب" })
  @IsString()
  @MaxLength(100, { message: "سبب البلاغ لا يتجاوز 100 حرف" })
  reason: string;

  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: "تفاصيل البلاغ لا تتجاوز 1000 حرف" })
  comment?: string;

  @IsOptional()
  @IsString()
  contactPhone?: string;
}

export class CheckReportStatusDto {
  @IsNotEmpty({ message: "نوع الهدف مطلوب" })
  targetType: string;

  @IsNotEmpty({ message: "معرف الهدف مطلوب" })
  targetId: string;
}

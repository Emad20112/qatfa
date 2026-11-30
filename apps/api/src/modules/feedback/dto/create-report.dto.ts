import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateReportDto {
  @ApiProperty({
    enum: ["STORE", "PRODUCT", "SELLER"],
    description: "نوع الهدف المبلغ عنه",
    example: "STORE",
  })
  @IsNotEmpty({ message: "نوع الهدف المبلغ عنه مطلوب" })
  @IsIn(["STORE", "PRODUCT", "SELLER"], {
    message: "نوع الهدف يجب أن يكون STORE أو PRODUCT أو SELLER",
  })
  targetType: "STORE" | "PRODUCT" | "SELLER";

  @ApiProperty({ description: "معرف الكيان المبلغ عنه (Store ID أو Product ID)", example: "store-123" })
  @IsNotEmpty({ message: "معرف الهدف مطلوب" })
  @IsString()
  targetId: string;

  @ApiProperty({ description: "سبب البلاغ المباشر", example: "بضاعة رديئة لا تطابق الصور" })
  @IsNotEmpty({ message: "سبب البلاغ مطلوب" })
  @IsString()
  @MaxLength(100, { message: "سبب البلاغ لا يتجاوز 100 حرف" })
  reason: string;

  @ApiPropertyOptional({ description: "تفاصيل وشرح إضافي للبلاغ" })
  @IsOptional()
  @IsString()
  @MaxLength(1000, { message: "تفاصيل البلاغ لا تتجاوز 1000 حرف" })
  comment?: string;

  @ApiPropertyOptional({ description: "رقم هاتف المبلغ للتواصل والمتابعة", example: "+967771234567" })
  @IsOptional()
  @IsString()
  @MaxLength(20)
  contactPhone?: string;
}

export class CheckReportStatusDto {
  @ApiProperty({ description: "نوع الهدف (STORE / PRODUCT / SELLER)" })
  @IsNotEmpty({ message: "نوع الهدف مطلوب" })
  @IsString()
  targetType: string;

  @ApiProperty({ description: "معرف الهدف" })
  @IsNotEmpty({ message: "معرف الهدف مطلوب" })
  @IsString()
  targetId: string;
}

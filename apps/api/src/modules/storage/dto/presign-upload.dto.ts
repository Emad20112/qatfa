import { IsIn, IsNotEmpty, IsOptional, IsString, MaxLength } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class PresignUploadDto {
  @ApiProperty({ description: "اسم الملف المراد رفعه (مثال: photo.webp)", example: "drop-123.webp" })
  @IsNotEmpty({ message: "اسم الملف مطلوب" })
  @IsString({ message: "اسم الملف يجب أن يكون نصاً" })
  @MaxLength(255, { message: "اسم الملف طويل جداً" })
  filename: string;

  @ApiPropertyOptional({
    description: "نوع محتوى MIME (افتراضي: image/webp)",
    example: "image/webp",
    default: "image/webp",
  })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  contentType?: string = "image/webp";

  @ApiPropertyOptional({
    enum: ["products", "stores", "avatars", "documents"],
    description: "المجلد المخصص في R2",
    default: "products",
  })
  @IsOptional()
  @IsIn(["products", "stores", "avatars", "documents"], {
    message: "المجلد يجب أن يكون أحد الخيارات: products, stores, avatars, documents",
  })
  folder?: "products" | "stores" | "avatars" | "documents" = "products";
}

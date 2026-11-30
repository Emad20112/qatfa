import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class CreateReviewDto {
  @ApiProperty({ description: "معرف المتجر / مفرش المقاوتي المراد تقييمه", example: "store-456" })
  @IsNotEmpty({ message: "معرف المتجر / المقاوتي مطلوب" })
  @IsString()
  storeId: string;

  @ApiProperty({ description: "التقييم بالنجوم من 1 إلى 5", minimum: 1, maximum: 5, example: 5 })
  @IsNotEmpty({ message: "التقييم بالنجوم مطلوب" })
  @IsInt({ message: "التقييم يجب أن يكون رقماً صحيحاً" })
  @Min(1, { message: "أقل تقييم هو نجمة واحدة" })
  @Max(5, { message: "أعلى تقييم هو 5 نجوم" })
  rating: number;

  @ApiPropertyOptional({ description: "تعليق المشتري ورأيه في الجودة والتعامل", example: "قات ممتاز ونظيف جداً وقطفة اليوم طرية" })
  @IsOptional()
  @IsString()
  @MaxLength(500, { message: "التعليق لا يتجاوز 500 حرف" })
  comment?: string;
}

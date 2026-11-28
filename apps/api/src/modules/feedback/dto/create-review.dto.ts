import { IsInt, IsNotEmpty, IsOptional, IsString, Max, MaxLength, Min } from "class-validator";

export class CreateReviewDto {
  @IsNotEmpty({ message: "معرف المتجر / المقاوتي مطلوب" })
  @IsString()
  storeId: string;

  @IsNotEmpty({ message: "التقييم بالنجوم مطلوب" })
  @IsInt({ message: "التقييم يجب أن يكون رقماً صحيحاً" })
  @Min(1, { message: "أقل تقييم هو نجمة واحدة" })
  @Max(5, { message: "أعلى تقييم هو 5 نجوم" })
  rating: number;

  @IsOptional()
  @IsString()
  @MaxLength(500, { message: "التعليق لا يتجاوز 500 حرف" })
  comment?: string;
}

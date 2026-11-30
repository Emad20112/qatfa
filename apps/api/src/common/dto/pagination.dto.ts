import { IsInt, IsOptional, IsPositive, IsString, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";

export class PaginationDto {
  @ApiPropertyOptional({ description: "رقم الصفحة (يبدأ من 1)", default: 1, minimum: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "رقم الصفحة يجب أن يكون رقماً صحيحاً" })
  @Min(1, { message: "أقل رقم للصفحة هو 1" })
  page?: number = 1;

  @ApiPropertyOptional({ description: "عدد العناصر لكل صفحة", default: 20, minimum: 1, maximum: 100 })
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: "عدد العناصر يجب أن يكون رقماً صحيحاً" })
  @Min(1, { message: "أقل حد للعناصر هو 1" })
  @Max(100, { message: "أقصى حد للعناصر هو 100" })
  limit?: number = 20;

  @ApiPropertyOptional({ description: "مؤشر الصفحة التالية (Cursor Pagination)" })
  @IsOptional()
  @IsString()
  cursor?: string;
}

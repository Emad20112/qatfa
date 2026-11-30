import { IsIn, IsOptional, IsString, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import type { FavoriteTargetType } from "../../../database/entities/favorite.entity";

export class CursorQueryDto {
  @ApiPropertyOptional({
    description: "مؤشر الترقيم Cursor من الاستجابة السابقة",
  })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({
    description: "عدد العناصر لكل صفحة",
    default: 20,
    minimum: 1,
    maximum: 50,
  })
  @IsOptional()
  @Type(() => Number)
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class FavoritesQueryDto extends CursorQueryDto {
  @ApiPropertyOptional({
    enum: ["STORE", "PRODUCT"],
    description: "تصفية حسب نوع الهدف",
  })
  @IsOptional()
  @IsIn(["STORE", "PRODUCT"], {
    message: "نوع الهدف يجب أن يكون STORE أو PRODUCT",
  })
  targetType?: FavoriteTargetType;
}

/** توثيق OpenAPI فقط — القيمة تُقرأ من مسار URL وتُتحقق في المتحكم. */
export class FavoriteTargetParamsDto {
  @ApiPropertyOptional({ enum: ["STORE", "PRODUCT"] })
  targetType: FavoriteTargetType;
}

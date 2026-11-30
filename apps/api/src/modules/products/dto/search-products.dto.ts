import {
  IsOptional,
  IsNumber,
  IsString,
  IsEnum,
  Min,
  Max,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { PriceUnit, QualityGrade } from "@qatfa/shared-types";

export class SearchProductsDto {
  @ApiPropertyOptional({ description: "معرف السوق المحدد" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  marketId?: number;

  @ApiPropertyOptional({ description: "معرف المديرية" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  districtId?: number;

  @ApiPropertyOptional({ description: "معرف المحافظة" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  governorateId?: number;

  @ApiPropertyOptional({ description: "نوع القات للبحث (مثال: شامي، همداني)" })
  @IsOptional()
  @IsString()
  qatType?: string;

  @ApiPropertyOptional({ enum: QualityGrade, description: "تصنيف الجودة" })
  @IsOptional()
  @IsEnum(QualityGrade)
  qualityGrade?: QualityGrade;

  @ApiPropertyOptional({ enum: PriceUnit, description: "وحدة البيع" })
  @IsOptional()
  @IsEnum(PriceUnit)
  priceUnit?: PriceUnit;

  @ApiPropertyOptional({ description: "الميزانية المستهدفة للبحث العكسي بالريال", minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  targetBudget?: number;

  @ApiPropertyOptional({ description: "نسبة التسامح مع الميزانية (افتراضي 0.1 أي ±10%)", default: 0.1 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0.01)
  @Max(0.5)
  budgetTolerance?: number = 0.1;

  @ApiPropertyOptional({ description: "الحد الأدنى للسعر" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  minPrice?: number;

  @ApiPropertyOptional({ description: "الحد الأقصى للسعر" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  maxPrice?: number;

  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: "عدد النتائج", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @ApiPropertyOptional({ description: "خط العرض للبحث المكاني" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lat?: number;

  @ApiPropertyOptional({ description: "خط الطول للبحث المكاني" })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  lng?: number;

  @ApiPropertyOptional({ description: "نصف قطر البحث بالكيلومتر", default: 5 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  radiusKm?: number = 5;
}

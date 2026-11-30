import {
  IsEnum,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Max,
  Min,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { StockStatus } from "@qatfa/shared-types";

export class FeedQueryDto {
  @ApiPropertyOptional({ description: "معرف السوق المختار" })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  marketId?: number;

  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;

  @ApiPropertyOptional({ description: "عدد العروض لكل صفحة", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;
}

export class UpdateStockDto {
  @ApiProperty({
    enum: StockStatus,
    description: "حالة توفر المنتج في المخزون (AVAILABLE / LOW_STOCK / SOLD_OUT)",
  })
  @IsNotEmpty({ message: "حالة المخزون مطلوبة" })
  @IsEnum(StockStatus, { message: "حالة المخزون غير صالحة" })
  stockStatus: StockStatus;
}

import {
  IsArray,
  IsEnum,
  IsIn,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  ArrayMaxSize,
  MaxLength,
  Min,
  ValidateIf,
} from "class-validator";
import { Type } from "class-transformer";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import type { OfferTargetType, OfferType } from "../../../database/entities/offer.entity";

export class CreateOfferDto {
  @ApiProperty({ enum: ["EXISTING_PRODUCT", "NEW_PRODUCT"] })
  @IsIn(["EXISTING_PRODUCT", "NEW_PRODUCT"])
  targetType: OfferTargetType;

  @ApiPropertyOptional({ format: "uuid" })
  @ValidateIf((dto: CreateOfferDto) => dto.targetType === "EXISTING_PRODUCT")
  @IsUUID()
  productId?: string;

  @ApiPropertyOptional({ description: "Product fields for a new unpublished product" })
  @ValidateIf((dto: CreateOfferDto) => dto.targetType === "NEW_PRODUCT")
  @IsObject()
  newProduct?: Record<string, unknown>;

  @ApiProperty({ enum: ["VIP", "STANDARD"] })
  @IsIn(["VIP", "STANDARD"])
  offerType: OfferType;

  @ApiProperty({ maxLength: 500 })
  @IsString()
  @MaxLength(500)
  offerText: string;

  @ApiProperty({ minimum: 1 })
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  offerPrice: number;

  @ApiPropertyOptional({ type: [String], maxItems: 5 })
  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  @ArrayMaxSize(5)
  images?: string[];
}
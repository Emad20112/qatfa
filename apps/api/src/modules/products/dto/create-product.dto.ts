import {
  IsNotEmpty,
  IsString,
  IsNumber,
  IsEnum,
  IsOptional,
  IsArray,
  Min,
  MaxLength,
} from "class-validator";
import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";
import { Currency, PriceUnit, QualityGrade } from "@qatfa/shared-types";

export class CreateProductDto {
  @ApiProperty({ description: "عنوان عرض القطفة", example: "رووس شامي سوبر قطفة الصباح" })
  @IsNotEmpty({ message: "عنوان القطفة مطلوب" })
  @IsString()
  @MaxLength(120, { message: "العنوان لا يتجاوز 120 حرفاً" })
  title: string;

  @ApiProperty({ description: "نوع القات (مثال: شامي، همداني، أرحبي، مطري، ضالعي)", example: "همداني" })
  @IsNotEmpty({ message: "نوع القات مطلوب" })
  @IsString()
  @MaxLength(60)
  qatType: string;

  @ApiPropertyOptional({
    enum: QualityGrade,
    description: "درجة الجودة وتصنيف القطفة",
    default: QualityGrade.RUOOS,
  })
  @IsOptional()
  @IsEnum(QualityGrade)
  qualityGrade?: QualityGrade = QualityGrade.RUOOS;

  @ApiProperty({ description: "سعر البيع بالريال اليمني", example: 5000, minimum: 100 })
  @IsNotEmpty({ message: "السعر مطلوب" })
  @IsNumber({}, { message: "السعر يجب أن يكون رقماً" })
  @Min(100, { message: "السعر يجب ألا يقل عن 100 ريال" })
  price: number;

  @ApiPropertyOptional({
    enum: Currency,
    description: "عملة البيع (طبعة صنعاء YER_OLD أو طبعة عدن YER_NEW)",
    default: Currency.YER_OLD,
  })
  @IsOptional()
  @IsEnum(Currency)
  currency?: Currency = Currency.YER_OLD;

  @ApiPropertyOptional({
    enum: PriceUnit,
    description: "وحدة القياس والبيع (حبة، قبضة، قلايد، كيس، كيلو)",
    default: PriceUnit.HABBAH,
  })
  @IsOptional()
  @IsEnum(PriceUnit)
  priceUnit?: PriceUnit = PriceUnit.HABBAH;

  @ApiPropertyOptional({ description: "كمية المخزون المتوفرة للبيع اليوم", default: 1 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  stockQuantity?: number = 1;

  @ApiPropertyOptional({ description: "منطقة القطاف والمصدر", example: "همدان - وادي ظهر" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  harvestRegion?: string;

  @ApiPropertyOptional({ description: "وقت القطاف", example: "اليوم فجراً الساعة 5:30" })
  @IsOptional()
  @IsString()
  @MaxLength(100)
  harvestTime?: string;

  @ApiPropertyOptional({ description: "قائمة صور القطفة الطازجة", type: [String] })
  @IsOptional()
  @IsArray()
  images?: string[];

  @ApiPropertyOptional({ description: "كود BlurHash للصورة لسرعة العرض في الموبايل" })
  @IsOptional()
  @IsString()
  blurHash?: string;
}

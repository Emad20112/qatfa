import { ApiProperty, ApiPropertyOptional } from "@nestjs/swagger";

export class PaginationMetaDto {
  @ApiProperty({ description: "رقم الصفحة الحالية", example: 1 })
  page: number;

  @ApiProperty({ description: "عدد العناصر في الصفحة", example: 20 })
  limit: number;

  @ApiProperty({ description: "إجمالي عدد العناصر المطابقة", example: 120 })
  totalItems: number;

  @ApiProperty({ description: "إجمالي عدد الصفحات", example: 6 })
  totalPages: number;
}

export class CursorPaginationMetaDto {
  @ApiPropertyOptional({
    description: "مؤشر الصفحة التالية أو null في حال كانت الصفحة الأخيرة",
    example: "eyJkYXRlIjoiMjAyNi0xMS0zMCJ9",
    nullable: true,
    type: String,
  })
  nextCursor?: string | null;

  @ApiProperty({ description: "هل توجد عناصر إضافية في الصفحات التالية", example: true })
  hasMore: boolean;

  @ApiProperty({ description: "الحد الأقصى لعدد العناصر", example: 20 })
  limit: number;
}

export class ApiErrorResponseDto {
  @ApiProperty({ description: "حالة نجاح العملية (دائماً false عند حدوث خطأ)", example: false })
  success: boolean = false;

  @ApiProperty({ description: "رمز حالة HTTP للخطأ", example: 400 })
  statusCode: number;

  @ApiProperty({ description: "رسالة الخطأ المعبرة باللغة العربية", example: "البيانات المدخلة غير صحيحة" })
  message: string;

  @ApiPropertyOptional({ description: "البيانات (دائماً null عند حدوث خطأ)", example: null, nullable: true, type: String })
  data: null = null;

  @ApiPropertyOptional({ description: "معلومات الترقيم", example: null, nullable: true, type: String })
  meta: null = null;

  @ApiPropertyOptional({ description: "مؤشر الترقيم", example: null, nullable: true, type: String })
  pagination: null = null;

  @ApiPropertyOptional({
    description: "كود الخطأ المعياري أو تفاصيل الحقول غير الصالحة",
    nullable: true,
    type: Object,
    example: {
      code: "VALIDATION_ERROR",
      details: ["رقم الهاتف مطلوب"],
    },
  })
  error: any;
}

export class StandardSuccessResponseDto<T = any> {
  @ApiProperty({ description: "حالة نجاح العملية", example: true })
  success: boolean = true;

  @ApiProperty({ description: "رمز حالة HTTP", example: 200 })
  statusCode: number = 200;

  @ApiProperty({ description: "رسالة توضيحية لنتيجة العملية", example: "تمت العملية بنجاح" })
  message: string;

  @ApiPropertyOptional({ description: "كائن أو مصفوفة البيانات المعادة", nullable: true, type: Object })
  data: T;

  @ApiPropertyOptional({ type: () => PaginationMetaDto, description: "بيانات الترقيم للصفحات التقليدية", nullable: true })
  meta?: PaginationMetaDto | null;

  @ApiPropertyOptional({ type: () => CursorPaginationMetaDto, description: "بيانات ترقيم المؤشر للطلبات المتتالية", nullable: true })
  pagination?: CursorPaginationMetaDto | null;

  @ApiPropertyOptional({ description: "حقل الخطأ (دائماً null عند النجاح)", example: null, nullable: true, type: String })
  error?: string | null = null;
}

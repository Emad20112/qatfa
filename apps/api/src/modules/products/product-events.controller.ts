import {
  Body,
  Controller,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Req,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { UseGuards } from "@nestjs/common";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import type { FastifyRequest } from "fastify";
import { OptionalJwtAuthGuard } from "../../common/guards/optional-jwt-auth.guard";
import { Public } from "../../common/decorators/roles.decorator";
import { ProductEventsService } from "./product-events.service";
import { CreateLeadDto } from "./dto/product-events.dto";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";
import { RedisService } from "../../common/redis/redis.service";
import type { User } from "../../database/entities/user.entity";

/**
 * تتبّع المشاهدة والنقر.
 *
 * - POST /products/:id/view : عام، fire-and-forget، مع حد 60/دقيقة لكل IP.
 * - POST /leads             : JWT اختياري، يكتب lead_clicks الحقيقي.
 */
@ApiTags("Product Events (المشاهدات والنقرات)")
@Controller()
export class ProductEventsController {
  constructor(
    private readonly productEventsService: ProductEventsService,
    private readonly redisService: RedisService,
  ) {}

  @Public()
  @Post("products/:id/view")
  @HttpCode(HttpStatus.ACCEPTED)
  @ApiOperation({
    summary: "تسجيل مشاهدة منتج (fire-and-forget)",
    description:
      "يُسجَّل مرة واحدة يومياً لكل زائر (بصمة مجهولة). لا يُفشل الطلب عند أي خطأ ولا يعطّل عرض المنتج.",
  })
  @ApiParam({ name: "id", description: "معرف المنتج UUID" })
  @ApiResponse({
    status: 202,
    description: "تم استلام الحدث",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 429,
    description: "تجاوز حد المشاهدات",
    type: ApiErrorResponseDto,
  })
  async recordView(
    @Param("id", ParseUUIDPipe) productId: string,
    @Req() req: FastifyRequest,
  ) {
    const ip = req.ip;
    const limit = await this.redisService.rateLimit(
      `view:${ip ?? "unknown"}`,
      60,
      60,
    );
    if (!limit.allowed) {
      // نُعيد 202 بصمت لأن العميل fire-and-forget ولا يجب أن يتأثر بالحد.
      return { counted: false };
    }

    const authUser = (req as unknown as { user?: User }).user;
    return this.productEventsService.recordView(productId, {
      userId: authUser?.id ?? null,
      ip,
      userAgent: req.headers["user-agent"] as string | undefined,
    });
  }

  @UseGuards(OptionalJwtAuthGuard)
  @Post("leads")
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تسجيل نقر تواصل (واتساب/اتصال) على عرض",
    description:
      "يُفعّل إحصاءات leads الحقيقية للبائع. لا يُخزَّن أي هوية أو رقم هاتف — فقط بصمة IP ومستخدم اختياري.",
  })
  @ApiResponse({
    status: 201,
    description: "تم تسجيل النقر",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: "بيانات غير صالحة",
    type: ApiErrorResponseDto,
  })
  async recordLead(@Body() dto: CreateLeadDto, @Req() req: FastifyRequest) {
    const authUser = (req as unknown as { user?: User }).user;
    return this.productEventsService.recordLead({
      storeId: dto.storeId,
      productId: dto.productId ?? null,
      userId: authUser?.id ?? null,
      clickType: dto.clickType,
      ip: req.ip,
    });
  }
}

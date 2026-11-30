import { Controller, Get, Query, UseGuards } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { UserRole } from "@qatfa/shared-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { User } from "../../database/entities/user.entity";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";
import {
  InteractionsListDto,
  InteractionsRangeDto,
  SellerInteractionsService,
} from "./seller-interactions.service";
import { BookingsService } from "../bookings/bookings.service";
import { BookingRequestsQueryDto } from "../bookings/dto/booking-request.dto";

/**
 * مركز تفاعلات البائع (API) — 7 مسارات.
 *
 * الحماية: `@Roles(SELLER, ADMIN)` + التحقق من ملكية المتجر داخل الخدمة في كل
 * مسار. الدور وحده لا يكفي.
 */
@ApiTags("Seller Interactions (مركز تفاعلات البائع)")
@Controller("seller/interactions")
@UseGuards(AuthGuard("jwt"), RolesGuard)
@Roles(UserRole.SELLER, UserRole.ADMIN)
@ApiBearerAuth()
export class SellerInteractionsController {
  constructor(
    private readonly service: SellerInteractionsService,
    private readonly bookingsService: BookingsService,
  ) {}

  @Get("summary")
  @ApiOperation({
    summary:
      "ملخص مؤشرات التفاعل (متابعون، مشاهدات، مفضلة، تقييمات، بلاغات، طلبات)",
    description: "استعلام واحد مجمّع مع كاش Redis لمدة 60 ثانية.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({
    status: 403,
    description: "صلاحية غير كافية",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: "لا يملك الحساب متجراً",
    type: ApiErrorResponseDto,
  })
  async summary(@CurrentUser() user: User) {
    return { data: await this.service.summary(user.id) };
  }

  @Get("views")
  @ApiOperation({
    summary: "أعلى المنتجات مشاهدة خلال 7 أو 30 يوماً",
    description:
      "من product_view_daily المجمّع مسبقاً عبر Trigger — بلا JOIN ولا مسح.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async views(@CurrentUser() user: User, @Query() query: InteractionsRangeDto) {
    const result = await this.service.topViewedProducts(
      user.id,
      query.days ?? 7,
      10,
    );
    return { data: result.data, meta: { days: result.days } };
  }

  @Get("favorites")
  @ApiOperation({
    summary: "عدّاد المفضلة لكل منتج (أرقام فقط، لا هويات)",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async favorites(@CurrentUser() user: User) {
    const result = await this.service.favoritesByProduct(user.id);
    return { data: result.data, meta: { storeFavorites: result.storeFavorites } };
  }

  @Get("leads")
  @ApiOperation({
    summary: "نقرات التواصل الحقيقية (واتساب/اتصال) خلال 7 أو 30 يوماً",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async leads(@CurrentUser() user: User, @Query() query: InteractionsRangeDto) {
    const result = await this.service.leads(user.id, query.days ?? 7);
    return { data: result.totals, meta: { days: result.days } };
  }

  @Get("reviews")
  @ApiOperation({ summary: "تقييمات المتجر المعتمدة (اسم الكاتب الأول فقط)" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async reviews(
    @CurrentUser() user: User,
    @Query() query: InteractionsListDto,
  ) {
    const result = await this.service.reviews(user.id, query.limit ?? 20);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get("reports")
  @ApiOperation({
    summary: "البلاغات على منتجات المتجر والمتجر (أرقام هواتف مقنّعة)",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async reports(
    @CurrentUser() user: User,
    @Query() query: InteractionsListDto,
  ) {
    const result = await this.service.reports(user.id, query.limit ?? 20);
    return { data: result.data, meta: { total: result.total } };
  }

  @Get("followers")
  @ApiOperation({ summary: "المتابعون (الاسم الأول + تاريخ المتابعة فقط)" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async followers(
    @CurrentUser() user: User,
    @Query() query: InteractionsListDto,
  ) {
    const result = await this.service.followers(user.id, query);
    return {
      data: result.data,
      pagination: result.pagination,
      meta: { ...result.meta, ...result.pagination },
    };
  }

  @Get("requests")
  @ApiOperation({
    summary: "طلبات الحجز الواردة لمتجر البائع مع فلتر الحالة",
    description: "وكيل نحيف يعيد استخدام BookingsService (تحقق الملكية نفسه).",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async requests(
    @CurrentUser() user: User,
    @Query() query: BookingRequestsQueryDto,
  ) {
    return this.bookingsService.listInbox(user.id, query);
  }
}

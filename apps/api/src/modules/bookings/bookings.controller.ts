import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import {
  ApiBearerAuth,
  ApiHeader,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { UserRole } from "@qatfa/shared-types";
import { BookingsService } from "./bookings.service";
import {
  BookingRequestsQueryDto,
  CreateBookingRequestDto,
} from "./dto/booking-request.dto";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { User } from "../../database/entities/user.entity";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

/**
 * طلبات الحجز — المرحلة 4.
 *
 * الحالات: SENT → SEEN → (EXPIRED | WITHDRAWN). لا «مكتمل»، لا دفع، لا كمية.
 * كل انتقالات الحالة تُفرض على الخادم؛ العميل لا يرسل الحالة النهائية.
 */
@ApiTags("Booking Requests (طلبات الحجز)")
@Controller("bookings/requests")
@UseGuards(AuthGuard("jwt"))
@ApiBearerAuth()
export class BookingsController {
  constructor(private readonly bookingsService: BookingsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiHeader({
    name: "Idempotency-Key",
    required: false,
    description:
      "مفتاح اختياري لمنع تكرار الطلب عند إعادة الإرسال على شبكة ضعيفة",
  })
  @ApiOperation({
    summary: "إنشاء طلب حجز جديد (بلا كمية، بلا دفع)",
    description:
      "يرسل نيّة حجز للبائع. السعر والوحدة والنوع تُقرأ من المنتج على الخادم. يُنشأ إشعار للبائع داخل نفس المعاملة.",
  })
  @ApiResponse({
    status: 201,
    description: "تم إنشاء طلب الحجز والإشعار",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: "طلب من متجرك غير مسموح",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: "القطفة غير متاحة",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: "المفرش مغلق أو يوجد طلب مفتوح مطابق اليوم",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 429,
    description: "تجاوز حد الطلبات",
    type: ApiErrorResponseDto,
  })
  async create(
    @CurrentUser() user: User,
    @Body() dto: CreateBookingRequestDto,
    @Headers("idempotency-key") idempotencyKey?: string,
  ) {
    return this.bookingsService.create(user, dto, idempotencyKey);
  }

  @Get("me")
  @ApiOperation({
    summary: "قائمة طلباتي (آخر 14 يوماً) بالترقيم المؤشري",
    description: "طلبات المشتري الحالية والسابقة مع حالاتها الحقيقية فقط.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async listMine(
    @CurrentUser() user: User,
    @Query() query: BookingRequestsQueryDto,
  ) {
    return this.bookingsService.listMine(user.id, query);
  }

  @Get("me/count")
  @ApiOperation({
    summary: "عدد طلباتي النشطة (SENT/SEEN)",
    description:
      "عدّاد خفيف يُستخدم في الملف الشخصي بدلاً من تحميل القائمة كاملة.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async countMine(@CurrentUser() user: User) {
    return this.bookingsService.countMine(user.id);
  }

  @Patch(":id/withdraw")
  @ApiOperation({
    summary: "سحب طلب حجز (SENT/SEEN → WITHDRAWN)",
    description:
      "المشتري مالك الطلب فقط. لا يمكن سحب طلب منتهٍ أو مسحوب مسبقاً (idempotent).",
  })
  @ApiParam({ name: "id", description: "معرف طلب الحجز UUID" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({
    status: 400,
    description: "الانتقال غير مسموح",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: "غير مصرح",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: "الطلب غير موجود",
    type: ApiErrorResponseDto,
  })
  async withdraw(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.withdraw(user.id, id);
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Get("inbox")
  @ApiOperation({
    summary: "صندوق طلبات البائع لمتجره مع فلتر الحالة",
    description:
      "البائع يرى طلبات متجره فقط. رقم المشتري يظهر مقنّعاً في القوائم.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({
    status: 403,
    description: "صلاحية غير كافية",
    type: ApiErrorResponseDto,
  })
  async inbox(
    @CurrentUser() user: User,
    @Query() query: BookingRequestsQueryDto,
  ) {
    return this.bookingsService.listInbox(user.id, query);
  }

  @UseGuards(RolesGuard)
  @Roles(UserRole.SELLER, UserRole.ADMIN)
  @Patch(":id/seen")
  @ApiOperation({
    summary: "تعليم طلب كمشاهَد (SENT → SEEN فقط)",
    description:
      "لا رجوع للحالة السابقة. يُنشئ إشعاراً للمشتري بأن بائعه اطّلع.",
  })
  @ApiParam({ name: "id", description: "معرف طلب الحجز UUID" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({
    status: 400,
    description: "الانتقال غير مسموح",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 403,
    description: "طلب من متجر آخر",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 404,
    description: "الطلب غير موجود",
    type: ApiErrorResponseDto,
  })
  async markSeen(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) id: string,
  ) {
    return this.bookingsService.markSeen(user.id, id);
  }
}

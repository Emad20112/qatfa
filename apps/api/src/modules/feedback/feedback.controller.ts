import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public } from "../../common/decorators/roles.decorator";
import { User } from "../../database/entities/user.entity";
import { CheckReportStatusDto, CreateReportDto } from "./dto/create-report.dto";
import { CreateReviewDto } from "./dto/create-review.dto";
import { FeedbackService } from "./feedback.service";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from "@nestjs/swagger";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Feedback & Moderation (التقييمات والبلاغات)")
@Controller("feedback")
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  /**
   * تقديم بلاغ جديد عن بائع أو منتج (يتطلب تسجيل الدخول وممنوع التكرار)
   */
  @UseGuards(AuthGuard("jwt"))
  @Post("reports")
  @HttpCode(HttpStatus.CREATED)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تقديم بلاغ جديد عن بائع أو منتج أو سوق",
    description: "إرسال شكوى أو بلاغ عن غش تجاري أو محتوى مضلل لمراجعته واتخاذ إجراءات رقابية فورية.",
  })
  @ApiResponse({ status: 201, description: "تم استلام البلاغ بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "بيانات البلاغ غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  @ApiResponse({ status: 409, description: "تم تقديم بلاغ سابق لنفس الكيان", type: ApiErrorResponseDto })
  async submitReport(
    @CurrentUser() user: User,
    @Body() dto: CreateReportDto,
  ) {
    const report = await this.feedbackService.createReport(user, dto);
    return {
      message: "تم استلام البلاغ بنجاح وجاري مراجعته من قبل إدارة المنصة.",
      data: report,
    };
  }

  /**
   * التحقق مما إذا كان المستخدم قد أبلغ مسبقاً
   */
  @UseGuards(AuthGuard("jwt"))
  @Get("reports/status")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "التحقق مما إذا كان المستخدم قد أبلغ مسبقاً عن هذا الكيان",
    description: "فحص حالة البلاغ السابق لمنع تكرار تقديم البلاغات العشوائية.",
  })
  @ApiResponse({ status: 200, description: "حالة البلاغ السابق", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  async checkReportStatus(
    @CurrentUser() user: User,
    @Query() query: CheckReportStatusDto,
  ) {
    const result = await this.feedbackService.checkReportStatus(
      user.id,
      query.targetType,
      query.targetId,
    );
    return {
      message: "حالة البلاغ السابق",
      data: result,
    };
  }

  /**
   * إضافة أو تحديث تقييم لمتجر
   */
  @UseGuards(AuthGuard("jwt"))
  @Post("reviews")
  @HttpCode(HttpStatus.OK)
  @ApiBearerAuth()
  @ApiOperation({
    summary: "إضافة أو تحديث تقييم لمتجر أو مقاوتي",
    description: "تقييم بالنجوم من 1 إلى 5 مع تعليق نصي اختياري لتقييم جودة القات وتعامل البائع.",
  })
  @ApiResponse({ status: 200, description: "تم حفظ التقييم بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "التقييم يجب أن يكون بين 1 و 5 نجوم", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  async submitReview(
    @CurrentUser() user: User,
    @Body() dto: CreateReviewDto,
  ) {
    const review = await this.feedbackService.createOrUpdateReview(user, dto);
    return {
      message: "تم حفظ التقييم بنجاح، شكراً لمشاركتك رأيك.",
      data: review,
    };
  }

  /**
   * جلب تقييمات متجر محدد (عام للجميع)
   */
  @Public()
  @Get("reviews/store/:storeId")
  @ApiOperation({
    summary: "جلب قائمة تقييمات متجر محدد",
    description: "استعراض آراء المشترين وتقييماتهم السابقة لمتجر المقاوتي.",
  })
  @ApiParam({ name: "storeId", description: "معرف المتجر", example: "store-456" })
  @ApiResponse({ status: 200, description: "قائمة التقييمات ومتوسط النجوم", type: StandardSuccessResponseDto })
  async getStoreReviews(@Param("storeId") storeId: string) {
    const reviews = await this.feedbackService.getStoreReviews(storeId);
    return {
      message: "تقييمات المتجر",
      data: reviews,
    };
  }
}

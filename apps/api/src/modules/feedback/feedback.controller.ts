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
} from "@nestjs/swagger";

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
  @ApiOperation({ summary: "تقديم بلاغ جديد عن بائع أو منتج أو سوق" })
  @ApiResponse({ status: 201, description: "تم استلام البلاغ بنجاح" })
  @ApiResponse({ status: 409, description: "تم تقديم بلاغ سابق لنفس الكيان" })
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
  @ApiOperation({ summary: "التحقق مما إذا كان المستخدم قد أبلغ مسبقاً عن هذا الكيان" })
  @ApiResponse({ status: 200, description: "حالة البلاغ السابق" })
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
  @ApiOperation({ summary: "إضافة أو تحديث تقييم لمتجر أو مقاوتي" })
  @ApiResponse({ status: 200, description: "تم حفظ التقييم بنجاح" })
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
  @ApiOperation({ summary: "جلب قائمة تقييمات متجر محدد" })
  @ApiResponse({ status: 200, description: "قائمة التقييمات ومتوسط النجوم" })
  async getStoreReviews(@Param("storeId") storeId: string) {
    const reviews = await this.feedbackService.getStoreReviews(storeId);
    return {
      message: "تقييمات المتجر",
      data: reviews,
    };
  }
}

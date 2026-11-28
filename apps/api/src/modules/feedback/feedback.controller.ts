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
import { CreateReportDto } from "./dto/create-report.dto";
import { CreateReviewDto } from "./dto/create-review.dto";
import { FeedbackService } from "./feedback.service";

@Controller("feedback")
export class FeedbackController {
  constructor(private readonly feedbackService: FeedbackService) {}

  /**
   * تقديم بلاغ جديد عن بائع أو منتج (يتطلب تسجيل الدخول وممنوع التكرار)
   */
  @UseGuards(AuthGuard("jwt"))
  @Post("reports")
  @HttpCode(HttpStatus.CREATED)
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
  async checkReportStatus(
    @CurrentUser() user: User,
    @Query("targetType") targetType: string,
    @Query("targetId") targetId: string,
  ) {
    const result = await this.feedbackService.checkReportStatus(
      user.id,
      targetType,
      targetId,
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
  async getStoreReviews(@Param("storeId") storeId: string) {
    const reviews = await this.feedbackService.getStoreReviews(storeId);
    return {
      message: "تقييمات المتجر",
      data: reviews,
    };
  }
}

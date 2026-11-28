import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Report } from "../../database/entities/report.entity";
import { Review } from "../../database/entities/review.entity";
import { Store } from "../../database/entities/store.entity";
import { User } from "../../database/entities/user.entity";
import { CreateReportDto } from "./dto/create-report.dto";
import { CreateReviewDto } from "./dto/create-review.dto";

@Injectable()
export class FeedbackService {
  private readonly logger = new Logger(FeedbackService.name);

  constructor(
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  /**
   * إنشاء بلاغ جديد مع التحقق الصارم من عدم التكرار لنفس المستخدم
   */
  async createReport(user: User, dto: CreateReportDto): Promise<Report> {
    const normalizedType =
      dto.targetType === "SELLER" ? "STORE" : dto.targetType;

    // التحقق من وجود بلاغ سابق لنفس المستخدم ونفس الهدف
    const existing = await this.reportRepository.findOne({
      where: {
        userId: user.id,
        targetType: normalizedType,
        targetId: dto.targetId,
      },
    });

    if (existing) {
      this.logger.warn(
        `المستخدم ${user.id} حاول تكرار البلاغ للهدف ${normalizedType}:${dto.targetId}`,
      );
      throw new BadRequestException(
        "لقد قمت بتقديم بلاغ مسبقاً عن هذا البائع أو المنتج، والبلاغ قيد المراجعة والمتابعة لدى الإدارة.",
      );
    }

    const report = this.reportRepository.create({
      userId: user.id,
      targetType: normalizedType,
      targetId: dto.targetId,
      reason: dto.reason,
      comment: dto.comment,
      contactPhone: dto.contactPhone || user.phoneNumber,
      status: "PENDING",
    });

    const saved = await this.reportRepository.save(report);
    this.logger.log(
      `تم استلام بلاغ جديد بنجاح من ${user.phoneNumber} للهدف ${normalizedType}:${dto.targetId}`,
    );
    return saved;
  }

  /**
   * فحص ما إذا كان المستخدم قد أبلغ مسبقاً عن هذا الهدف
   */
  async checkReportStatus(
    userId: string,
    targetType: string,
    targetId: string,
  ): Promise<{ hasReported: boolean; reportId?: string; status?: string }> {
    const normalizedType = targetType === "SELLER" ? "STORE" : targetType;
    const existing = await this.reportRepository.findOne({
      where: {
        userId,
        targetType: normalizedType,
        targetId,
      },
    });

    if (existing) {
      return {
        hasReported: true,
        reportId: existing.id,
        status: existing.status,
      };
    }

    return { hasReported: false };
  }

  /**
   * إضافة أو تحديث تقييم لمتجر / مقاوتي
   */
  async createOrUpdateReview(
    user: User,
    dto: CreateReviewDto,
  ): Promise<Review> {
    const store = await this.storeRepository.findOne({
      where: { id: dto.storeId },
    });
    if (!store) {
      throw new NotFoundException("المتجر أو المفرش المطلوب غير موجود");
    }

    let review = await this.reviewRepository.findOne({
      where: { userId: user.id, storeId: dto.storeId },
    });

    if (review) {
      review.rating = dto.rating;
      if (dto.comment !== undefined) {
        review.comment = dto.comment;
      }
      review = await this.reviewRepository.save(review);
    } else {
      review = this.reviewRepository.create({
        userId: user.id,
        storeId: dto.storeId,
        rating: dto.rating,
        comment: dto.comment,
        isVisible: true,
      });
      review = await this.reviewRepository.save(review);
    }

    this.logger.log(
      `تم تسجيل تقييم (${dto.rating} نجوم) للمتجر ${dto.storeId} بواسطة ${user.phoneNumber}`,
    );
    return review;
  }

  /**
   * جلب تقييمات متجر محدد
   */
  async getStoreReviews(storeId: string): Promise<Review[]> {
    return this.reviewRepository.find({
      where: { storeId, isVisible: true },
      relations: ["user"],
      order: { createdAt: "DESC" },
      take: 50,
    });
  }
}

import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { IsIn, IsInt, IsOptional, IsString, Max, Min } from "class-validator";
import { Type } from "class-transformer";
import { ApiPropertyOptional } from "@nestjs/swagger";
import { In, MoreThanOrEqual, Repository } from "typeorm";
import { Store } from "../../database/entities/store.entity";
import { StoreFollower } from "../../database/entities/store-follower.entity";
import { Favorite } from "../../database/entities/favorite.entity";
import { ProductViewDaily } from "../../database/entities/product-view-daily.entity";
import { Product } from "../../database/entities/product.entity";
import { Review } from "../../database/entities/review.entity";
import { Report } from "../../database/entities/report.entity";
import { LeadClick } from "../../database/entities/lead-click.entity";
import { BookingRequest } from "../../database/entities/booking-request.entity";
import { RedisService } from "../../common/redis/redis.service";
import { maskPhoneNumber } from "../../common/utils/redaction.util";

export class InteractionsRangeDto {
  @ApiPropertyOptional({
    description: "عدد الأيام للخلف (7 أو 30)",
    default: 7,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @IsIn([7, 30], { message: "المدى المسموح 7 أو 30 يوماً" })
  days?: 7 | 30;
}

export class InteractionsListDto {
  @ApiPropertyOptional({ description: "عدد العناصر", default: 20 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(50)
  limit?: number = 20;

  @ApiPropertyOptional({ description: "مؤشر الترقيم Cursor" })
  @IsOptional()
  @IsString()
  cursor?: string;
}

/**
 * مركز تفاعلات البائع — المرحلة 5.
 *
 * قواعد صارمة:
 *  - كل مسار يتحقق من ملكية المتجر (store.userId === user.id) وليس فقط الدور.
 *  - أرقام فقط لمن شاهد/فضّل — لا كشف هويات (تهديد #7).
 *  - أرقام المشترين في الطلبات/البلاغات مقنّعة عبر maskPhoneNumber.
 *  - استعلام مجمّع واحد للـ summary + كاش Redis 60 ثانية.
 */
@Injectable()
export class SellerInteractionsService {
  constructor(
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(StoreFollower)
    private readonly followerRepository: Repository<StoreFollower>,
    @InjectRepository(Favorite)
    private readonly favoriteRepository: Repository<Favorite>,
    @InjectRepository(ProductViewDaily)
    private readonly viewDailyRepository: Repository<ProductViewDaily>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Review)
    private readonly reviewRepository: Repository<Review>,
    @InjectRepository(Report)
    private readonly reportRepository: Repository<Report>,
    @InjectRepository(LeadClick)
    private readonly leadRepository: Repository<LeadClick>,
    @InjectRepository(BookingRequest)
    private readonly bookingRepository: Repository<BookingRequest>,
    private readonly redisService: RedisService,
  ) {}

  /** يجلب متجر المستخدم أو يرفض بصراحة — نقطة التحقق الوحيدة للملكية. */
  async requireStore(userId: string): Promise<Store> {
    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store) {
      throw new NotFoundException("لا يملك هذا الحساب متجراً");
    }
    return store;
  }

  private daysAgo(days: number): Date {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }

  private dayKey(days: number): string {
    return this.daysAgo(days).toISOString().slice(0, 10);
  }

  /** KPI المجمّعة — مصدرها أعمدة مشتقة + استعلامات مركّزة مع كاش 60s. */
  async summary(userId: string) {
    const store = await this.requireStore(userId);
    const cacheKey = `interactions:${store.id}:summary`;
    const cached = await this.redisService.get(cacheKey);
    if (cached) return cached;

    const followersTotal = await this.followerRepository.count({
      where: { storeId: store.id },
    });
    const newFollowers7d = await this.followerRepository.count({
      where: {
        storeId: store.id,
        createdAt: MoreThanOrEqual(this.daysAgo(7)),
      },
    });

    const productIds = (
      await this.productRepository.find({
        where: { storeId: store.id },
        select: ["id"],
      })
    ).map((p) => p.id);

    // المشاهدات: تجميع يومي مسبق عبر Trigger — لا مسح على product_views.
    let productViews7d = 0;
    if (productIds.length > 0) {
      const rows = await this.viewDailyRepository.find({
        where: {
          storeId: store.id,
          day: MoreThanOrEqual(this.dayKey(7)),
        },
        select: ["views"],
      });
      productViews7d = rows.reduce(
        (sum, row) => sum + Number(row.views ?? 0),
        0,
      );
    }

    // المفضلة: متجر + منتجاته (أرقام فقط).
    let favorites = await this.favoriteRepository.count({
      where: { targetType: "STORE", targetId: store.id },
    });
    if (productIds.length > 0) {
      favorites += await this.favoriteRepository.count({
        where: { targetType: "PRODUCT", targetId: In(productIds) },
      });
    }

    const reviews = await this.reviewRepository.count({
      where: { storeId: store.id, isApproved: true },
    });

    const reportsOpen = await this.reportRepository.count({
      where: {
        targetId: In([store.id, ...productIds]),
        status: In(["PENDING", "INVESTIGATING", "OPEN"]),
      },
    });

    const requestsNew = await this.bookingRepository.count({
      where: { storeId: store.id, status: "SENT" },
    });

    const refreshed = await this.storeRepository.findOne({
      where: { id: store.id },
      select: ["id", "averageRating", "ratingsCount", "followersCount"],
    });

    const result = {
      followers: Number(refreshed?.followersCount ?? followersTotal),
      newFollowers7d,
      productViews7d,
      favorites,
      reviews,
      avgRating: Number(refreshed?.averageRating ?? 0),
      ratingsCount: Number(refreshed?.ratingsCount ?? reviews),
      reportsOpen,
      requestsNew,
      generatedAt: new Date().toISOString(),
    };

    await this.redisService.setWithTtl(cacheKey, result, 60);
    return result;
  }

  /** أعلى المنتجات مشاهدة خلال المدى (7/30) من product_view_daily. */
  async topViewedProducts(userId: string, days: 7 | 30, limit = 10) {
    const store = await this.requireStore(userId);
    const rows = await this.viewDailyRepository.find({
      where: { storeId: store.id, day: MoreThanOrEqual(this.dayKey(days)) },
    });

    const totals = new Map<string, number>();
    for (const row of rows) {
      totals.set(
        row.productId,
        (totals.get(row.productId) ?? 0) + Number(row.views),
      );
    }

    const products = await this.productRepository.find({
      where: { storeId: store.id },
      select: ["id", "title", "qatType", "stockStatus", "isActive"],
    });
    const meta = new Map(products.map((p) => [p.id, p]));

    const data = [...totals.entries()]
      .map(([productId, views]) => ({
        productId,
        title: meta.get(productId)?.title ?? "منتج محذوف",
        qatType: meta.get(productId)?.qatType ?? null,
        stockStatus: meta.get(productId)?.stockStatus ?? null,
        views,
      }))
      .sort((a, b) => b.views - a.views)
      .slice(0, Math.min(Math.max(limit, 1), 50));

    return { days, data };
  }

  /** عدّاد المفضلة لكل منتج — أرقام فقط، لا هويات. */
  async favoritesByProduct(userId: string) {
    const store = await this.requireStore(userId);
    const products = await this.productRepository.find({
      where: { storeId: store.id },
      select: ["id", "title", "isActive"],
    });
    if (products.length === 0) return { data: [] };

    const favorites = await this.favoriteRepository.find({
      where: {
        targetType: "PRODUCT",
        targetId: In(products.map((p) => p.id)),
      },
      select: ["targetId"],
    });

    const counts = new Map<string, number>();
    for (const fav of favorites) {
      counts.set(fav.targetId, (counts.get(fav.targetId) ?? 0) + 1);
    }

    const storeFavorite = await this.favoriteRepository.count({
      where: { targetType: "STORE", targetId: store.id },
    });

    return {
      storeFavorites: storeFavorite,
      data: products
        .map((p) => ({
          productId: p.id,
          title: p.title,
          isActive: p.isActive,
          favorites: counts.get(p.id) ?? 0,
        }))
        .sort((a, b) => b.favorites - a.favorites),
    };
  }

  /** نقرات التواصل الحقيقية من lead_clicks (واتساب/اتصال). */
  async leads(userId: string, days: 7 | 30) {
    const store = await this.requireStore(userId);
    const rows = await this.leadRepository.find({
      where: {
        storeId: store.id,
        createdAt: MoreThanOrEqual(this.daysAgo(days)),
      },
      select: ["clickType", "createdAt", "productId"],
    });

    const whatsapp = rows.filter((r) => r.clickType === "WHATSAPP").length;
    const calls = rows.filter((r) => r.clickType === "CALL").length;

    return {
      days,
      totals: {
        whatsappClicks: whatsapp,
        phoneCalls: calls,
        total: rows.length,
      },
    };
  }

  /** تقييمات المتجر المعتمدة فقط مع بيانات مختصرة للكاتب. */
  async reviews(userId: string, limit = 20) {
    const store = await this.requireStore(userId);
    const rows = await this.reviewRepository.find({
      where: { storeId: store.id, isApproved: true },
      relations: ["user"],
      order: { createdAt: "DESC" },
    });

    return {
      data: rows.slice(0, Math.min(Math.max(limit, 1), 50)).map((row) => ({
        id: row.id,
        rating: row.rating,
        comment: row.comment,
        tags: row.tags ?? null,
        createdAt: row.createdAt,
        sellerReply: row.sellerReply,
        // الاسم الأول فقط — لا هواتف (خصوصية).
        authorName: row.user?.fullName?.split(" ")[0] ?? "مشتري",
      })),
      total: rows.length,
    };
  }

  /** البلاغات على منتجات المتجر/المتجر نفسه. */
  async reports(userId: string, limit = 20) {
    const store = await this.requireStore(userId);
    const products = await this.productRepository.find({
      where: { storeId: store.id },
      select: ["id", "title"],
    });
    const titleById = new Map(products.map((p) => [p.id, p.title]));

    const rows = await this.reportRepository.find({
      where: {
        targetType: In(["STORE", "PRODUCT"]),
        targetId: In([store.id, ...products.map((p) => p.id)]),
      },
      relations: ["user"],
      order: { createdAt: "DESC" },
    });

    return {
      data: rows.slice(0, Math.min(Math.max(limit, 1), 50)).map((row) => ({
        id: row.id,
        targetType: row.targetType,
        targetId: row.targetId,
        targetTitle:
          row.targetType === "STORE"
            ? store.storeName
            : (titleById.get(row.targetId) ?? "منتج"),
        reason: row.reason,
        status: row.status,
        createdAt: row.createdAt,
        reporterPhone: row.contactPhone
          ? maskPhoneNumber(row.contactPhone)
          : row.user?.phoneNumber
            ? maskPhoneNumber(row.user.phoneNumber)
            : null,
      })),
      total: rows.length,
    };
  }

  /** المتابعون: الاسم الأول + تاريخ المتابعة — لا أرقام هواتف. */
  async followers(userId: string, query: { limit?: number; cursor?: string }) {
    const store = await this.requireStore(userId);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);

    const rows = await this.followerRepository.find({
      where: { storeId: store.id },
      relations: ["user"],
      order: { createdAt: "DESC" },
    });

    const page = rows.slice(0, limit);
    const hasMore = rows.length > limit;
    return {
      data: page.map((row) => ({
        followedAt: row.createdAt,
        firstName: row.user?.fullName?.split(" ")[0] ?? "مستخدم",
        avatarUrl: row.user?.avatarUrl ?? null,
      })),
      pagination: { nextCursor: null, hasMore, limit },
      meta: { limit, hasMore, total: rows.length },
    };
  }

  /** طلبات الحجز الواردة — يُعاد استخدام منطق BookingsService في المتحكم. */
  async requestsCountByStatus(userId: string) {
    const store = await this.requireStore(userId);
    const counts: Record<string, number> = {};
    for (const status of ["SENT", "SEEN", "EXPIRED", "WITHDRAWN"] as const) {
      counts[status] = await this.bookingRepository.count({
        where: { storeId: store.id, status },
      });
    }
    return { storeId: store.id, counts };
  }

  /** للاستخدام الداخلي: هل يملك هذا المستخدم هذا المتجر؟ */
  async ownsStore(userId: string, storeId: string): Promise<boolean> {
    const store = await this.storeRepository.findOne({
      where: { id: storeId, userId },
      select: ["id"],
    });
    return Boolean(store);
  }

  /** دالة مساعدة للاختبارات/الاستعلامات الزمنية. */
  static olderThan(days: number): Date {
    return new Date(Date.now() - days * 24 * 60 * 60 * 1000);
  }
}

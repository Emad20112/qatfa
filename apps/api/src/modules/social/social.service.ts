import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { StoreFollower } from "../../database/entities/store-follower.entity";
import {
  Favorite,
  FavoriteTargetType,
} from "../../database/entities/favorite.entity";
import { Store } from "../../database/entities/store.entity";
import { Product } from "../../database/entities/product.entity";
import { RedisService } from "../../common/redis/redis.service";
import { decodeCursor, encodeCursor } from "../../common/utils/cursor.util";

/**
 * خدمة المتابعة والمفضلة — المرحلة 3.
 *
 * قواعد صارمة:
 *  - العدّادات (`stores.followers_count`) تُدار في قاعدة البيانات عبر Trigger
 *    فقط. لا كتابة من هنا — نقرأ القيمة بعد الحفظ.
 *  - منع متابعة/تفضيل متجرك (403) قبل أي كتابة.
 *  - لا نكشف هوية المستخدمين لبعضهم عبر هذه المسارات.
 *  - القوائم cursor-based فقط.
 */
@Injectable()
export class SocialService {
  constructor(
    @InjectRepository(StoreFollower)
    private readonly followerRepository: Repository<StoreFollower>,
    @InjectRepository(Favorite)
    private readonly favoriteRepository: Repository<Favorite>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    private readonly redisService: RedisService,
  ) {}

  /** 429 موحّد مع كود خطأ RATE_LIMITED (يقرأه AllExceptionsFilter). */
  private throwRateLimited(message: string): never {
    throw new HttpException(
      { message, code: "RATE_LIMITED" },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** Toggle idempotent للمتابعة، مع إبطال كاش المتجر والقائمة. */
  async toggleFollow(userId: string, storeId: string) {
    // حد أعلى 30 عملية متابعة/دقيقة لكل مستخدم — منع إساءة الاستخدام.
    const limit = await this.redisService.rateLimit(`follow:${userId}`, 30, 60);
    if (!limit.allowed) {
      this.throwRateLimited(
        "تم تجاوز الحد المسموح لعمليات المتابعة، يرجى المحاولة بعد قليل",
      );
    }

    const store = await this.storeRepository.findOne({
      where: { id: storeId },
    });
    if (!store) {
      throw new NotFoundException("المتجر غير موجود");
    }
    if (store.userId === userId) {
      throw new ForbiddenException("لا يمكنك متابعة متجرك");
    }

    const existing = await this.followerRepository.findOne({
      where: { userId, storeId },
    });

    if (existing) {
      await this.followerRepository.delete({ id: existing.id });
    } else {
      await this.followerRepository.save(
        this.followerRepository.create({ userId, storeId }),
      );
    }

    const refreshed = await this.storeRepository.findOne({
      where: { id: storeId },
      select: ["id", "followersCount"],
    });

    await this.redisService.invalidateStore(storeId);
    await this.redisService.del(`store:detail:${storeId}`);
    await this.redisService.delByPattern(`stores:following:${userId}:*`);

    return {
      isFollowing: !existing,
      followersCount: Number(refreshed?.followersCount ?? 0),
    };
  }

  /** المتاجر التي يتابعها المستخدم — cursor على created_at. */
  async listFollowing(
    userId: string,
    query: { cursor?: string; limit?: number },
  ) {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    const cacheKey = `stores:following:${userId}:${query.cursor || "start"}:${limit}`;
    const cached = await this.redisService.get(cacheKey);
    if (cached) return cached;

    const qb = this.followerRepository
      .createQueryBuilder("f")
      .innerJoinAndSelect("f.store", "store")
      .leftJoinAndSelect("store.market", "market")
      .select([
        "f.id",
        "f.createdAt",
        "store.id",
        "store.storeName",
        "store.slug",
        "store.logoUrl",
        "store.bio",
        "store.isOpenNow",
        "store.isVerifiedBadge",
        "store.averageRating",
        "store.ratingsCount",
        "store.followersCount",
        "store.marketId",
        "market.nameAr",
      ])
      .where("f.userId = :userId", { userId });

    const decoded = decodeCursor(query.cursor);
    if (decoded && decoded.sortValue) {
      qb.andWhere("(f.createdAt, f.id) < (:cursorDate, :cursorId)", {
        cursorDate: new Date(decoded.sortValue),
        cursorId: decoded.id,
      });
    }

    qb.orderBy("f.createdAt", "DESC")
      .addOrderBy("f.id", "DESC")
      .take(limit + 1);

    const rows = await qb.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor(last.createdAt.toISOString(), last.id)
        : null;

    const response = {
      data: page.map((row) => ({
        followedAt: row.createdAt,
        store: row.store,
      })),
      pagination: { nextCursor, hasMore, limit },
      meta: { limit, hasMore, nextCursor },
    };

    await this.redisService.set(cacheKey, response, 60);
    return response;
  }

  /** Toggle مفضلة لهدف متجر أو منتج. */
  async toggleFavorite(
    userId: string,
    targetType: FavoriteTargetType,
    targetId: string,
  ) {
    const limit = await this.redisService.rateLimit(`favorite:${userId}`, 60, 60);
    if (!limit.allowed) {
      this.throwRateLimited(
        "تم تجاوز الحد المسموح لعمليات المفضلة، يرجى المحاولة بعد قليل",
      );
    }

    if (targetType !== "STORE" && targetType !== "PRODUCT") {
      throw new BadRequestException("نوع الهدف يجب أن يكون STORE أو PRODUCT");
    }

    if (targetType === "STORE") {
      const store = await this.storeRepository.findOne({
        where: { id: targetId },
        select: ["id", "userId"],
      });
      if (!store) throw new NotFoundException("المتجر غير موجود");
      if (store.userId === userId) {
        throw new ForbiddenException("لا يمكنك إضافة متجرك للمفضلة");
      }
    } else {
      const product = await this.productRepository.findOne({
        where: { id: targetId },
        select: ["id"],
      });
      if (!product) throw new NotFoundException("المنتج غير موجود");
    }

    const existing = await this.favoriteRepository.findOne({
      where: { userId, targetType, targetId },
    });

    if (existing) {
      await this.favoriteRepository.delete({ id: existing.id });
    } else {
      await this.favoriteRepository.save(
        this.favoriteRepository.create({ userId, targetType, targetId }),
      );
    }

    await this.redisService.delByPattern(`favorites:${userId}:*`);

    return { isFavorite: !existing, targetType, targetId };
  }

  /** قائمة مفضلة المستخدم — cursor. */
  async listFavorites(
    userId: string,
    query: { targetType?: FavoriteTargetType; cursor?: string; limit?: number },
  ) {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    const qb = this.favoriteRepository
      .createQueryBuilder("f")
      .where("f.userId = :userId", { userId });

    if (query.targetType) {
      qb.andWhere("f.targetType = :targetType", {
        targetType: query.targetType,
      });
    }

    const decoded = decodeCursor(query.cursor);
    if (decoded && decoded.sortValue) {
      qb.andWhere("(f.createdAt, f.id) < (:cursorDate, :cursorId)", {
        cursorDate: new Date(decoded.sortValue),
        cursorId: decoded.id,
      });
    }

    qb.orderBy("f.createdAt", "DESC")
      .addOrderBy("f.id", "DESC")
      .take(limit + 1);

    const rows = await qb.getMany();
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor(last.createdAt.toISOString(), last.id)
        : null;

    return {
      data: page,
      pagination: { nextCursor, hasMore, limit },
      meta: { limit, hasMore, nextCursor },
    };
  }

  /** حذف مفضلة صريح مع التحقق من الملكية. */
  async removeFavorite(userId: string, favoriteId: string) {
    const existing = await this.favoriteRepository.findOne({
      where: { id: favoriteId },
    });
    if (!existing) {
      throw new NotFoundException("العنصر غير موجود في المفضلة");
    }
    if (existing.userId !== userId) {
      throw new ForbiddenException("غير مصرح بحذف هذا العنصر");
    }
    await this.favoriteRepository.delete({ id: favoriteId });
    await this.redisService.delByPattern(`favorites:${userId}:*`);
    return { removed: true };
  }
}

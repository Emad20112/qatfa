import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  NotFoundException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, EntityManager, In, LessThanOrEqual, MoreThan, MoreThanOrEqual, Repository } from "typeorm";
import { Inject, Optional } from "@nestjs/common";
import {
  BOOKING_REQUEST_STATUSES,
  BookingRequest,
  BookingRequestStatus,
} from "../../database/entities/booking-request.entity";
import { Product } from "../../database/entities/product.entity";
import { Store } from "../../database/entities/store.entity";
import { User } from "../../database/entities/user.entity";
import { Notification } from "../../database/entities/notification.entity";
import { OffersService } from "../offers/offers.service";
import { RedisService } from "../../common/redis/redis.service";
import { decodeCursor, encodeCursor } from "../../common/utils/cursor.util";
import { maskPhoneNumber } from "../../common/utils/redaction.util";
import { CreateBookingRequestDto } from "./dto/booking-request.dto";
import { generateBookingReferenceCode } from "./booking-reference.util";

/** مدة صلاحية طلب الحجز (قرار Q1 في الـ roadmap). */
export const BOOKING_REQUEST_TTL_DAYS = 14;

/** آخر 14 يوماً فقط في قائمة المشتري. */
const BUYER_HISTORY_DAYS = 14;

/** الحالات التي تُعد «نشطة» لمشتري في عدّاد القيمة. */
export const ACTIVE_BOOKING_STATUSES: readonly BookingRequestStatus[] = [
  "SENT",
  "SEEN",
];

@Injectable()
export class BookingsService {
  private readonly logger = new Logger(BookingsService.name);

  constructor(
    @InjectRepository(BookingRequest)
    private readonly bookingRepository: Repository<BookingRequest>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    @InjectRepository(Notification)
    private readonly notificationRepository: Repository<Notification>,
    private readonly offersService: OffersService,
    /**
     * DataSource مطلوب للمعاملات في وضع PostgreSQL. غير متاح في وضع الاختبار
     * المعزول (In-Memory)، لذا نتحوّل تلقائياً إلى التنفيذ المباشر هناك.
     * ملاحظة: وضع الذاكرة للاختبارات فقط ولا يخدم الإنتاج أبداً.
     */
    @Optional()
    @Inject(DataSource)
    private readonly dataSource: DataSource | null,
    private readonly redisService: RedisService,
  ) {}

  /**
   * ينفّذ العملية داخل معاملة إن توفر DataSource (PostgreSQL)، وإلا ينفّذها
   * مباشرة عبر الـ Repository (وضع اختبار الذاكرة فقط).
   */
  private async inTransaction<T>(
    work: (manager: EntityManager | null) => Promise<T>,
  ): Promise<T> {
    if (this.dataSource) {
      return this.dataSource.transaction((manager) => work(manager));
    }
    return work(null);
  }

  // -------------------------------------------------------------------------
  // إنشاء طلب حجز
  // -------------------------------------------------------------------------

  /**
   * إنشاء طلب حجز: تحقق كامل على الخادم + إشعار داخل نفس المعاملة.
   *
   * ضوابط:
   *  - السعر/الوحدة/النوع تُقرأ من المنتج لا من العميل.
   *  - المنتج يجب أن يكون نشطاً، والمتجر مفتوحاً.
   *  - لا يمكن طلب حجز من متجرك.
   *  - Idempotency-Key اختياري في Redis + قيد uq_br_recent في DB كحزام ثانٍ.
   */
  async create(
    buyer: User,
    dto: CreateBookingRequestDto,
    idempotencyKey?: string,
  ) {
    const rate = await this.redisService.rateLimit(
      `booking:create:${buyer.id}`,
      10,
      60,
    );
    if (!rate.allowed) {
      this.throwRateLimited(
        "تم تجاوز الحد المسموح بإنشاء طلبات الحجز، يرجى المحاولة بعد قليل",
      );
    }

    // 1. Idempotency: نفس المفتاح لنفس المستخدم يعيد نفس النتيجة دون إنشاء جديد.
    const idemKey = idempotencyKey
      ? `idem:booking:${buyer.id}:${idempotencyKey}`
      : null;
    if (idemKey) {
      const previous = await this.redisService.get<any>(idemKey);
      if (previous) return previous;
    }

    // 2. المنتج مع متجرِه — لا نثق بأي بيانات من العميل.
    const product = await this.productRepository.findOne({
      where: { id: dto.productId },
      relations: ["store"],
    });
    if (!product || !product.isActive) {
      throw new NotFoundException("القطفة غير متاحة");
    }
    const store =
      product.store ??
      (await this.storeRepository.findOne({
        where: { id: product.storeId },
      }));
    if (!store) {
      throw new NotFoundException("المتجر غير موجود");
    }
    if (store.userId === buyer.id) {
      throw new ForbiddenException("لا يمكنك طلب حجز من متجرك");
    }
    if (!store.isOpenNow) {
      throw new ConflictException("المفرش مغلق حالياً");
    }

    // السعر الفعلي يُحسب من قاعدة موحدة واحدة (OffersService) لتطابق البطاقة
    // والتفاصيل والحجز، ولإعادة التحقق من الأهلية داخل نفس العملية.
    const activeOffer = await this.offersService.activeOfferForProduct(product.id);

    const note = dto.note?.trim() || null;

    // ضابط عمل: لا يوجد أكثر من عرض معتمد ساري لنفس المنتج في الوقت نفسه
    // (منعاً لتضارب السعر بين السطح والحجز).

    // 2b. حزام أول: فحص طلب مفتوح مطابق لنفس المشتري/المنتج في نفس اليوم.
    //     (uq_br_recent في DB يبقى الحزام النهائي ضد التسابق بين الطلبات).
    const dayStart = new Date();
    dayStart.setHours(0, 0, 0, 0);
    const duplicate = await this.bookingRepository.findOne({
      where: {
        buyerId: buyer.id,
        productId: product.id,
        status: In(ACTIVE_BOOKING_STATUSES),
        createdAt: MoreThanOrEqual(dayStart),
      },
      select: ["id", "status"],
    });
    if (duplicate) {
      throw new ConflictException(
        "لديك طلب حجز مفتوح لنفس القطفة اليوم، يرجى متابعة الطلب السابق",
      );
    }

    // 3. إنشاء الطلب + الإشعار داخل معاملة واحدة: لا طلب بلا إشعار.
    let saved: BookingRequest;
    try {
      saved = await this.inTransaction(async (manager) => {
        const repo = manager
          ? manager.getRepository(BookingRequest)
          : this.bookingRepository;
        const request = repo.create({
          referenceCode: generateBookingReferenceCode(),
          buyerId: buyer.id,
          storeId: store.id,
          productId: product.id,
          offerId: activeOffer?.id ?? null,
          productTitle: product.title,
          qatType: product.qatType,
          qualityGrade: product.qualityGrade,
          priceUnit: product.priceUnit,
          agreedPrice: activeOffer ? Number(activeOffer.offerPrice) : Number(product.price),
          currency: product.currency ?? null,
          note,
          contactPref: dto.contactPref,
          status: "SENT",
          expiresAt: new Date(
            Date.now() + BOOKING_REQUEST_TTL_DAYS * 24 * 60 * 60 * 1000,
          ),
        });
        const created = await repo.save(request);

        const notificationRepo = manager
          ? manager.getRepository(Notification)
          : this.notificationRepository;
        await notificationRepo.save(
          notificationRepo.create({
            userId: store.userId,
            type: "NEW_BOOKING_REQUEST",
            title: "طلب حجز جديد",
            body: `${buyer.fullName} طلب حجز «${product.title}» — ${created.referenceCode}`,
            data: {
              storeId: store.id,
              bookingId: created.id,
              referenceCode: created.referenceCode,
              deepLink: `qatfa://seller/interactions?tab=requests&booking=${created.id}`,
            },
            isRead: false,
          }),
        );

        return created;
      });
    } catch (error: any) {
      // uq_br_recent: طلب مفتوح مطابق لنفس المنتج في نفس اليوم
      if (error?.code === "23505") {
        throw new ConflictException(
          "لديك طلب حجز مفتوح لنفس القطفة اليوم، يرجى متابعة الطلب السابق",
        );
      }
      throw error;
    }

    const payload = this.toDto(saved, {
      buyerName: buyer.fullName,
      buyerPhone: buyer.phoneNumber,
      storeName: store.storeName,
      storePhoneWhatsapp: store.phoneWhatsapp ?? null,
    });

    await this.redisService.delByPattern(`interactions:${store.id}:*`);
    if (idemKey) {
      await this.redisService.setWithTtl(idemKey, payload, 600);
    }

    this.logger.log(
      `طلب حجز جديد ${saved.referenceCode} من ${maskPhoneNumber(buyer.phoneNumber)}`,
    );
    return payload;
  }

  // -------------------------------------------------------------------------
  // قوائم المشتري والبائع
  // -------------------------------------------------------------------------

  /** طلبات المشتري: آخر 14 يوماً فقط، cursor. */
  async listMine(
    buyerId: string,
    query: { cursor?: string; limit?: number; status?: BookingRequestStatus },
  ) {
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);
    const since = new Date(
      Date.now() - BUYER_HISTORY_DAYS * 24 * 60 * 60 * 1000,
    );

    const qb = this.bookingRepository
      .createQueryBuilder("b")
      .innerJoinAndSelect("b.store", "store")
      .select([
        "b.id",
        "b.referenceCode",
        "b.productId",
        "b.productTitle",
        "b.qatType",
        "b.qualityGrade",
        "b.priceUnit",
        "b.agreedPrice",
        "b.currency",
        "b.note",
        "b.contactPref",
        "b.status",
        "b.seenAt",
        "b.expiresAt",
        "b.createdAt",
        "store.id",
        "store.storeName",
        "store.slug",
        "store.logoUrl",
        "store.isOpenNow",
        "store.phoneWhatsapp",
      ])
      .where("b.buyerId = :buyerId", { buyerId })
      .andWhere("b.createdAt >= :since", { since });

    if (query.status) {
      qb.andWhere("b.status = :status", { status: query.status });
    }

    return this.paginate(qb, query.cursor, limit, (row) =>
      this.toDto(row, { storeName: row.store?.storeName }),
    );
  }

  /** صندوق البائع: طلبات متجره مع فلتر الحالة. */
  async listInbox(
    sellerId: string,
    query: { cursor?: string; limit?: number; status?: BookingRequestStatus },
  ) {
    const store = await this.requireOwnedStore(sellerId);
    const limit = Math.min(Math.max(Number(query.limit) || 20, 1), 50);

    const qb = this.bookingRepository
      .createQueryBuilder("b")
      .innerJoinAndSelect("b.buyer", "buyer")
      .select([
        "b.id",
        "b.referenceCode",
        "b.productId",
        "b.productTitle",
        "b.qatType",
        "b.qualityGrade",
        "b.priceUnit",
        "b.agreedPrice",
        "b.currency",
        "b.note",
        "b.contactPref",
        "b.status",
        "b.seenAt",
        "b.expiresAt",
        "b.createdAt",
        "buyer.id",
        "buyer.fullName",
        "buyer.phoneNumber",
      ])
      .where("b.storeId = :storeId", { storeId: store.id });

    if (query.status) {
      qb.andWhere("b.status = :status", { status: query.status });
    }

    return this.paginate(qb, query.cursor, limit, (row) =>
      this.toDto(row, {
        buyerName: row.buyer?.fullName,
        // رقم المشتري يُكشف للبائع بعد الطلب فقط، ومقنّعاً في القوائم (تهديد #8).
        buyerPhone: row.buyer?.phoneNumber
          ? maskPhoneNumber(row.buyer.phoneNumber)
          : null,
      }),
    );
  }

  /** عدّاد الطلبات النشطة للمشتري (يستخدمه الملف الشخصي). */
  async countMine(buyerId: string) {
    const count = await this.bookingRepository.count({
      where: { buyerId, status: In(ACTIVE_BOOKING_STATUSES) },
    });
    return { activeCount: Number(count ?? 0) };
  }

  // -------------------------------------------------------------------------
  // انتقالات الحالة (خادم هو مصدر الحقيقة)
  // -------------------------------------------------------------------------

  /** المشتري يسحب طلبه: SENT/SEEN → WITHDRAWN فقط. */
  async withdraw(buyerId: string, bookingId: string) {
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException("طلب الحجز غير موجود");
    }
    if (booking.buyerId !== buyerId) {
      throw new ForbiddenException("غير مصرح بتعديل هذا الطلب");
    }

    if (booking.status === "WITHDRAWN") {
      return this.toDto(booking, {});
    }
    if (booking.status !== "SENT" && booking.status !== "SEEN") {
      throw new BadRequestException(
        "لا يمكن سحب طلب منتهي الصلاحية — الحالات المسموحة: أُرسل أو شوهد",
      );
    }

    booking.status = "WITHDRAWN";
    const saved = await this.bookingRepository.save(booking);
    await this.redisService.delByPattern(`interactions:${booking.storeId}:*`);
    return this.toDto(saved, {});
  }

  /** البائع يعلّم الطلب كمشاهَد: SENT → SEEN فقط (لا رجوع). */
  async markSeen(sellerId: string, bookingId: string) {
    const store = await this.requireOwnedStore(sellerId);
    const booking = await this.bookingRepository.findOne({
      where: { id: bookingId },
    });
    if (!booking) {
      throw new NotFoundException("طلب الحجز غير موجود");
    }
    if (booking.storeId !== store.id) {
      throw new ForbiddenException("غير مصرح بالوصول لطلبات متجر آخر");
    }

    if (booking.status === "SEEN") {
      return this.toDto(booking, {});
    }
    if (booking.status !== "SENT") {
      throw new BadRequestException(
        "يمكن تعليم الطلب كمشاهَد فقط من حالة «أُرسل»",
      );
    }

    booking.status = "SEEN";
    booking.seenAt = new Date();
    const saved = await this.bookingRepository.save(booking);

    await this.inTransaction(async (manager) => {
      const notificationRepo = manager
        ? manager.getRepository(Notification)
        : this.notificationRepository;
      await notificationRepo.save(
        notificationRepo.create({
          userId: booking.buyerId,
          type: "REQUEST_SEEN",
          title: "تم الاطلاع على طلبك",
          body: `اطّلع البائع على طلب الحجز ${booking.referenceCode}`,
          data: {
            storeId: booking.storeId,
            bookingId: booking.id,
            referenceCode: booking.referenceCode,
            deepLink: `qatfa://bookings?booking=${booking.id}`,
          },
          isRead: false,
        }),
      );
    });

    await this.redisService.delByPattern(`interactions:${booking.storeId}:*`);
    return this.toDto(saved, {});
  }

  // -------------------------------------------------------------------------
  // مهمة دورية: SENT/SEEN → EXPIRED بعد expires_at
  // -------------------------------------------------------------------------

  /**
   * إعادة الطلبات المنتهية إلى EXPIRED. idempotent — آمنة للتشغيل المتكرر.
   *
   * تجلب معرّفات محدودة أولاً (cursor داخلي) ثم تحدّثها.
   * في PostgreSQL الحقيقي يُستحسن تنفيذها كـ UPDATE...WHERE id IN (subquery
   * FOR UPDATE SKIP LOCKED) — لكننا نبقى هنا على واجهة Repository القياسية
   * لتعمل في وضع الاختبار أيضاً؛ الحجم محدود بـ batchSize فلا قفل طويل.
   */
  async expireOverdue(batchSize = 500): Promise<{ expired: number }> {
    const overdue = await this.bookingRepository.find({
      where: {
        status: In(ACTIVE_BOOKING_STATUSES),
        expiresAt: LessThanOrEqual(new Date()),
      },
      order: { expiresAt: "ASC" },
      take: batchSize,
    });

    if (overdue.length === 0) return { expired: 0 };

    const storeIds = new Set(overdue.map((row) => row.storeId));
    const now = new Date();
    for (const row of overdue) {
      row.status = "EXPIRED";
      row.updatedAt = now;
    }
    await this.bookingRepository.save(overdue);

    for (const storeId of storeIds) {
      await this.redisService.delByPattern(`interactions:${storeId}:*`);
    }
    this.logger.log(`تم إنهاء صلاحية ${overdue.length} طلب حجز`);
    return { expired: overdue.length };
  }

  // -------------------------------------------------------------------------
  // أدوات داخلية
  // -------------------------------------------------------------------------

  private async requireOwnedStore(userId: string): Promise<Store> {
    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store) {
      throw new NotFoundException("لا يملك هذا الحساب متجراً");
    }
    return store;
  }

  private async paginate<T extends BookingRequest>(
    qb: ReturnType<Repository<BookingRequest>["createQueryBuilder"]>,
    cursor: string | undefined,
    limit: number,
    map: (row: T) => any,
  ) {
    const decoded = decodeCursor(cursor);
    if (decoded && decoded.sortValue) {
      qb.andWhere("(b.createdAt, b.id) < (:cursorDate, :cursorId)", {
        cursorDate: new Date(decoded.sortValue),
        cursorId: decoded.id,
      });
    }
    qb.orderBy("b.createdAt", "DESC")
      .addOrderBy("b.id", "DESC")
      .take(limit + 1);

    const rows = (await qb.getMany()) as unknown as T[];
    const hasMore = rows.length > limit;
    const page = hasMore ? rows.slice(0, limit) : rows;
    const last = page[page.length - 1];
    const nextCursor =
      hasMore && last
        ? encodeCursor(last.createdAt.toISOString(), last.id)
        : null;

    return {
      data: page.map(map),
      pagination: { nextCursor, hasMore, limit },
      meta: { limit, hasMore, nextCursor },
    };
  }

  private toDto(
    booking: BookingRequest,
    extra: {
      buyerName?: string | null;
      buyerPhone?: string | null;
      storeName?: string | null;
      storePhoneWhatsapp?: string | null;
    },
  ) {
    return {
      id: booking.id,
      referenceCode: booking.referenceCode,
      status: booking.status,
      productId: booking.productId,
      productTitle: booking.productTitle,
      qatType: booking.qatType,
      qualityGrade: booking.qualityGrade,
      priceUnit: booking.priceUnit,
      agreedPrice: Number(booking.agreedPrice),
      currency: booking.currency,
      note: booking.note,
      contactPref: booking.contactPref,
      seenAt: booking.seenAt,
      expiresAt: booking.expiresAt,
      createdAt: booking.createdAt,
      storeId: booking.storeId,
      buyerId: booking.buyerId,
      storeName: extra.storeName ?? null,
      storePhoneWhatsapp: extra.storePhoneWhatsapp ?? null,
      buyerName: extra.buyerName ?? null,
      buyerPhone: extra.buyerPhone ?? null,
      // لا quantity: قرار D1 ثابت.
    };
  }

  private throwRateLimited(message: string): never {
    throw new HttpException(
      { message, code: "RATE_LIMITED" },
      HttpStatus.TOO_MANY_REQUESTS,
    );
  }

  /** فحص داخلي أن الحالة ضمن القائمة المعتمدة (حماية من أي بيانات قديمة). */
  static isValidStatus(status: string): status is BookingRequestStatus {
    return (BOOKING_REQUEST_STATUSES as readonly string[]).includes(status);
  }
}

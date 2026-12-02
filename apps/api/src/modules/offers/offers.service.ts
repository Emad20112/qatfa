import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
  Optional,
} from "@nestjs/common";
import { InjectDataSource, InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, IsNull, LessThanOrEqual, MoreThan, Repository } from "typeorm";
import { Currency, PriceUnit, QualityGrade, StockStatus } from "@qatfa/shared-types";
import { RedisService } from "../../common/redis/redis.service";
import { Offer, OfferStatus, OfferType } from "../../database/entities/offer.entity";
import { Notification, NotificationType } from "../../database/entities/notification.entity";
import { Product } from "../../database/entities/product.entity";
import { Store } from "../../database/entities/store.entity";
import { User } from "../../database/entities/user.entity";
import { CreateOfferDto } from "./dto/create-offer.dto";

const VIP_DURATION_MS = 48 * 60 * 60 * 1000;
/**
 * مدة العرض العادي: قرار تجاري مؤقت محدد صراحةً (7 أيام).
 * يمكن تغييره من هذا الموضع الواحد، وهو مفروض على الخادم فقط ويُحسب من وقت
 * الاعتماد، مثل VIP تماماً. لا يُعرض العرض العادي في أي سطح ترعوي.
 */
export const STANDARD_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const OFFER_STATUSES: OfferStatus[] = [
  "PENDING",
  "APPROVED",
  "REJECTED",
  "CANCELLED",
  "EXPIRED",
];

@Injectable()
export class OffersService {
  constructor(
    @InjectRepository(Offer) private readonly offerRepository: Repository<Offer>,
    @InjectRepository(Store) private readonly storeRepository: Repository<Store>,
    @InjectRepository(Product) private readonly productRepository: Repository<Product>,
    private readonly redisService: RedisService,
    @Optional() @InjectDataSource() private readonly dataSource: DataSource | null,
  ) {}

  async create(user: User, dto: CreateOfferDto) {
    const store = await this.storeRepository.findOne({ where: { userId: user.id } });
    if (!store) throw new NotFoundException("لم يتم العثور على متجر البائع");

    const rate = await this.redisService.rateLimit(`seller:offer:${store.id}`, 5, 3600, true);
    if (!rate.allowed) throw new HttpException("تجاوزت الحد المسموح لإرسال طلبات العروض", HttpStatus.TOO_MANY_REQUESTS);

    let originalPrice: number;
    let currency: string;
    let priceUnit: string;
    let productId: string | null = null;
    let newProductData: Record<string, unknown> | null = null;

    if (dto.targetType === "EXISTING_PRODUCT") {
      const product = await this.productRepository
        .createQueryBuilder("product")
        .setLock("pessimistic_write")
        .where("product.id = :productId", { productId: dto.productId })
        .andWhere("product.storeId = :storeId", { storeId: store.id })
        .getOne();
      if (!product) throw new NotFoundException("المنتج غير موجود في متجرك");
      productId = product.id;
      originalPrice = Number(product.price);
      currency = product.currency;
      priceUnit = product.priceUnit;
      const pendingOrActive = await this.offerRepository.findOne({
        where: [
          { productId, status: "PENDING" },
          { productId, status: "APPROVED", expiresAt: IsNull() },
          { productId, status: "APPROVED", expiresAt: MoreThan(new Date()) },
        ],
      });
      if (pendingOrActive) {
        throw new ConflictException("يوجد طلب أو عرض سارٍ لهذا المنتج بالفعل");
      }
    } else {
      newProductData = this.validateNewProduct(dto.newProduct);
      originalPrice = Number(newProductData.price);
      currency = String(newProductData.currency ?? Currency.YER_OLD);
      priceUnit = String(newProductData.priceUnit ?? PriceUnit.HABBAH);
    }

    const offerPrice = Number(dto.offerPrice);
    if (!Number.isFinite(originalPrice) || originalPrice <= 0 || !Number.isFinite(offerPrice) || offerPrice <= 0 || offerPrice >= originalPrice) {
      throw new BadRequestException("سعر العرض يجب أن يكون موجباً وأقل من السعر الأساسي");
    }

    const offer = this.offerRepository.create({
      storeId: store.id,
      submittedBy: user.id,
      targetType: dto.targetType,
      productId,
      newProductData,
      offerType: dto.offerType,
      offerText: dto.offerText.trim(),
      originalPrice,
      offerPrice,
      currency,
      priceUnit,
      images: this.validateImages(dto.images ?? []),
      status: "PENDING",
    });
    const saved = await this.offerRepository.save(offer);
    return this.mapSellerOffer(saved);
  }

  /**
   * حالة العرض الحالية لكل منتج (PENDING/APPROVED/…) لتغذية الجداول الإدارية.
   */
  async mapOfferStatesByProduct(
    productIds: string[],
  ): Promise<Map<string, { id: string; status: OfferStatus; offerType: OfferType; expiresAt: Date | null }>> {
    const map = new Map<
      string,
      { id: string; status: OfferStatus; offerType: OfferType; expiresAt: Date | null }
    >();
    if (productIds.length === 0) return map;
    const offers = await this.offerRepository.find({
      where: [
        { productId: In(productIds), status: "PENDING" },
        { productId: In(productIds), status: "APPROVED" },
      ],
    });
    const now = new Date();
    for (const offer of offers) {
      if (!offer.productId) continue;
      if (offer.status === "APPROVED" && offer.expiresAt && offer.expiresAt <= now) {
        continue;
      }
      // PENDING يغلب على APPROVED في العرض الإداري ليُمنع إرسال طلب ثانٍ.
      const existing = map.get(offer.productId);
      if (!existing || offer.status === "PENDING") {
        map.set(offer.productId, {
          id: offer.id,
          status: offer.status,
          offerType: offer.offerType,
          expiresAt: offer.expiresAt,
        });
      }
    }
    return map;
  }

  /**
   * العرض المعتمد الساري لمنتج واحد — لتغذية بطاقة المنتج ومسارات الحجز
   * بسعر موحد بلا تكرار لقواعد الأهلية.
   */
  async activeOfferForProduct(productId: string): Promise<Offer | null> {
    const now = new Date();
    const offer = await this.offerRepository.findOne({
      where: [
        {
          productId,
          status: "APPROVED",
          startsAt: LessThanOrEqual(now),
          expiresAt: MoreThan(now),
        },
        {
          productId,
          status: "APPROVED",
          startsAt: LessThanOrEqual(now),
          expiresAt: IsNull(),
        },
      ],
      order: { reviewedAt: "DESC" },
    });
    return offer ?? null;
  }

  async listMine(user: User) {
    const store = await this.storeRepository.findOne({ where: { userId: user.id } });
    if (!store) return [];
    const offers = await this.offerRepository.find({
      where: { storeId: store.id },
      relations: ["product", "createdProduct"],
      order: { submittedAt: "DESC" },
    });
    return offers.map((offer) => ({
      ...this.mapSellerOffer(offer),
      productTitle:
        offer.product?.title ??
        offer.createdProduct?.title ??
        (offer.newProductData?.title as string | undefined) ??
        null,
    }));
  }

  /**
   * منتجات متجر البائع المصادق فقط — لتغذية نموذج اختيار المنتج القائم.
   * لا يتحقق هنا من وجود عرض ساري (يُتحقق عند الإرسال مجدداً على الخادم).
   */
  async listMyProducts(user: User) {
    const store = await this.storeRepository.findOne({ where: { userId: user.id } });
    if (!store) return [];
    const products = await this.productRepository.find({
      where: { storeId: store.id, isActive: true },
      order: { createdAt: "DESC" },
    });
    const activeOffers = await this.offerRepository.find({
      where: [
        { storeId: store.id, status: "APPROVED", expiresAt: IsNull() },
        { storeId: store.id, status: "APPROVED", expiresAt: MoreThan(new Date()) },
        { storeId: store.id, status: "PENDING" },
      ],
    });
    const busy = new Map(
      activeOffers
        .filter((offer) => offer.productId)
        .map((offer) => [offer.productId as string, offer.status]),
    );
    return products.map((product) => ({
      id: product.id,
      title: product.title,
      qatType: product.qatType,
      qualityGrade: product.qualityGrade,
      price: Number(product.price),
      currency: product.currency,
      priceUnit: product.priceUnit,
      images: product.images ?? [],
      stockStatus: product.stockStatus,
      blockedByOfferStatus: busy.get(product.id) ?? null,
    }));
  }

  async cancel(id: string, user: User) {
    const store = await this.storeRepository.findOne({ where: { userId: user.id } });
    if (!store) throw new NotFoundException("لم يتم العثور على متجر البائع");
    const offer = await this.offerRepository.findOne({ where: { id, storeId: store.id } });
    if (!offer) throw new NotFoundException("العرض غير موجود في متجرك");
    if (offer.status === "CANCELLED") {
      return this.mapSellerOffer(offer);
    }
    if (!["PENDING", "APPROVED"].includes(offer.status)) {
      throw new ConflictException("لا يمكن إلغاء هذا العرض في حالته الحالية");
    }
    offer.status = "CANCELLED";
    const saved = await this.offerRepository.save(offer);
    await this.invalidatePublicCache();
    return this.mapSellerOffer(saved);
  }

  async listAdmin(status?: string) {
    if (status && status !== "ALL" && !OFFER_STATUSES.includes(status as OfferStatus)) {
      throw new BadRequestException("حالة العرض غير صالحة");
    }
    const where = status && status !== "ALL" && OFFER_STATUSES.includes(status as OfferStatus)
      ? { status: status as OfferStatus }
      : undefined;
    const offers = await this.offerRepository.find({
      where,
      relations: ["store", "store.market", "submitter", "product", "createdProduct"],
      order: { submittedAt: "ASC" },
    });
    const rows = offers.map((offer) => ({
      ...this.mapSellerOffer(offer),
      storeName: offer.store?.storeName ?? null,
      storeSlug: offer.store?.slug ?? null,
      marketName: offer.store?.market?.nameAr ?? null,
      stallNumber: offer.store?.stallNumber ?? null,
      storeIsOpenNow: offer.store?.isOpenNow ?? null,
      sellerPhone: offer.store?.phoneCall ?? offer.store?.phoneWhatsapp ?? null,
      sellerName: offer.submitter?.fullName ?? null,
      product: offer.product ?? offer.createdProduct ?? offer.newProductData,
    }));
    const summary = OFFER_STATUSES.reduce<Record<string, number>>(
      (acc, key) => ({ ...acc, [key]: 0 }),
      {},
    );
    for (const offer of offers) {
      summary[offer.status] = (summary[offer.status] ?? 0) + 1;
    }
    return { data: rows, summary };
  }

  async listPublic(type?: string) {
    if (type && type !== "VIP" && type !== "STANDARD") {
      throw new BadRequestException("نوع العرض غير صالح");
    }
    const offerType = type as OfferType | undefined;
    const now = new Date();
    const offers = await this.offerRepository.find({
      where: offerType
        ? { status: "APPROVED", offerType }
        : { status: "APPROVED" },
      relations: ["store", "store.market", "product", "createdProduct"],
      order: { startsAt: "DESC" },
    });
    return offers
      .filter(
        (offer) =>
          offer.startsAt &&
          offer.startsAt <= now &&
          (!offer.expiresAt || offer.expiresAt > now),
      )
      .filter((offer) => {
        const product = offer.product ?? offer.createdProduct;
        return (
          (!product ||
            (product.isActive && product.stockStatus === StockStatus.AVAILABLE)) &&
          (!offer.store || offer.store.isOpenNow)
        );
      })
      .map((offer) => this.mapPublicOffer(offer));
  }

  async getPublic(id: string) {
    const offer = await this.offerRepository.findOne({
      where: { id },
      relations: ["store", "store.market", "product", "createdProduct"],
    });
    if (!offer) throw new NotFoundException("العرض غير موجود أو انتهت صلاحيته");

    const now = new Date();
    const product = offer.product ?? offer.createdProduct;
    const isLive =
      offer.status === "APPROVED" &&
      !!offer.startsAt &&
      offer.startsAt <= now &&
      (!offer.expiresAt || offer.expiresAt > now) &&
      (!product || (product.isActive && product.stockStatus === StockStatus.AVAILABLE)) &&
      (!offer.store || offer.store.isOpenNow);
    if (!isLive) {
      throw new NotFoundException("العرض غير موجود أو انتهت صلاحيته");
    }
    return this.mapPublicOffer(offer);
  }

  async approve(id: string, reviewer: User, notes?: string) {
    if (!this.dataSource) {
      throw new ConflictException("اعتماد العروض يتطلب قاعدة بيانات تدعم المعاملات");
    }
    const saved = await this.dataSource.transaction(async (manager) => {
      const offers = manager.getRepository(Offer);
      const offer = await offers
        .createQueryBuilder("offer")
        .setLock("pessimistic_write")
        .where("offer.id = :id", { id })
        .getOne();
      if (!offer) throw new NotFoundException("طلب العرض غير موجود");
      if (offer.status !== "PENDING") {
        throw new ConflictException("تمت مراجعة هذا الطلب مسبقاً");
      }

      const store = await manager.getRepository(Store).findOne({
        where: { id: offer.storeId },
      });
      if (!store?.isOpenNow) {
        throw new ConflictException("لا يمكن اعتماد عرض لمتجر مغلق حالياً");
      }

      if (offer.productId) {
        const conflictingOffer = await offers.findOne({
          where: [
            { productId: offer.productId, status: "PENDING" },
            {
              productId: offer.productId,
              status: "APPROVED",
              expiresAt: IsNull(),
            },
            {
              productId: offer.productId,
              status: "APPROVED",
              expiresAt: MoreThan(new Date()),
            },
          ],
        });
        if (conflictingOffer && conflictingOffer.id !== offer.id) {
          throw new ConflictException("يوجد طلب أو عرض سارٍ لهذا المنتج بالفعل");
        }
      }

      let createdProductId: string | null = null;
      if (offer.targetType === "NEW_PRODUCT") {
        const payload = this.validateNewProduct(offer.newProductData);
        const product = manager.getRepository(Product).create({
          storeId: offer.storeId,
          title: String(payload.title),
          qatType: String(payload.qatType),
          qualityGrade:
            (payload.qualityGrade as QualityGrade) ?? QualityGrade.RUOOS,
          price: Number(payload.price),
          currency: (payload.currency as Currency) ?? Currency.YER_OLD,
          priceUnit: (payload.priceUnit as PriceUnit) ?? PriceUnit.HABBAH,
          stockQuantity: Number(payload.stockQuantity ?? 1),
          stockStatus: StockStatus.AVAILABLE,
          harvestRegion: payload.harvestRegion
            ? String(payload.harvestRegion)
            : null,
          harvestTime: payload.harvestTime ? String(payload.harvestTime) : null,
          images: this.validateImages(
            Array.isArray(payload.images) ? (payload.images as string[]) : [],
          ),
          isActive: true,
        });
        const created = await manager.getRepository(Product).save(product);
        createdProductId = created.id;
      }

      const now = new Date();
      offer.createdProductId = createdProductId;
      offer.status = "APPROVED";
      offer.reviewedBy = reviewer.id;
      offer.reviewedAt = now;
      offer.adminNotes = notes?.trim() || null;
      offer.startsAt = now;
      offer.expiresAt =
        offer.offerType === "VIP"
          ? new Date(now.getTime() + VIP_DURATION_MS)
          : new Date(now.getTime() + STANDARD_DURATION_MS);
      return offers.save(offer);
    });
    await this.invalidatePublicCache();
    await this.notify(
      saved.submittedBy,
      "OFFER_APPROVED",
      "تم اعتماد عرضك",
      saved.offerType === "VIP"
        ? "عرضك VIP ظاهر الآن في الصفحة الرئيسية وصفحة العروض لمدة 48 ساعة."
        : "عرضك ظاهر الآن في صفحة العروض.",
      saved.id,
    );
    return this.mapSellerOffer(saved);
  }

  async reject(id: string, reviewer: User, notes?: string) {
    if (!notes?.trim()) throw new BadRequestException("سبب الرفض مطلوب");
    if (!this.dataSource) {
      throw new ConflictException("مراجعة العروض تتطلب قاعدة بيانات تدعم المعاملات");
    }
    return this.dataSource.transaction(async (manager) => {
      const offers = manager.getRepository(Offer);
      const offer = await offers
        .createQueryBuilder("offer")
        .setLock("pessimistic_write")
        .where("offer.id = :id", { id })
        .getOne();
      if (!offer) throw new NotFoundException("طلب العرض غير موجود");
      if (offer.status !== "PENDING") {
        throw new ConflictException("تمت مراجعة هذا الطلب مسبقاً");
      }
      offer.status = "REJECTED";
      offer.reviewedBy = reviewer.id;
      offer.reviewedAt = new Date();
      offer.adminNotes = notes.trim();
      const saved = await offers.save(offer);
      await this.notify(
        saved.submittedBy,
        "OFFER_REJECTED",
        "تم رفض طلب العرض",
        `سبب الرفض: ${notes.trim()}`,
        saved.id,
      );
      return this.mapSellerOffer(saved);
    });
  }

  /** إشعار داخلي للبائع بقرار الإدارة (اختياري: لا يفشل القرار إن تعذر). */
  private async notify(
    userId: string,
    type: string,
    title: string,
    body: string,
    offerId: string,
  ): Promise<void> {
    if (!this.dataSource) return;
    try {
      await this.dataSource.transaction(async (manager) => {
        const notifications = manager.getRepository(Notification);
        await notifications.save(
          notifications.create({
            userId,
            type: type as NotificationType,
            title,
            body,
            data: {
              offerId,
              deepLink: "qatfa://seller/offers",
            },
            isRead: false,
          }),
        );
      });
    } catch {
      // الإشعار ميزة مساعدة ولا يجب أن يتسبب في كسر قرار المراجعة المكتمل.
    }
  }

  private validateNewProduct(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== "object" || Array.isArray(value)) {
      throw new BadRequestException("بيانات المنتج الجديد مطلوبة");
    }
    const input = value as Record<string, unknown>;
    const data: Record<string, unknown> = {
      title: input.title,
      qatType: input.qatType,
      price: input.price,
      qualityGrade: input.qualityGrade,
      currency: input.currency,
      priceUnit: input.priceUnit,
      stockQuantity: input.stockQuantity,
      harvestRegion: input.harvestRegion,
      harvestTime: input.harvestTime,
      images: input.images,
      blurHash: input.blurHash,
    };
    if (typeof data.title !== "string" || !data.title.trim() || data.title.length > 120 ||
        typeof data.qatType !== "string" || !data.qatType.trim() || data.qatType.length > 60 ||
        !Number.isFinite(Number(data.price)) || Number(data.price) < 100 ||
        (data.qualityGrade !== undefined && !Object.values(QualityGrade).includes(data.qualityGrade as QualityGrade)) ||
        (data.currency !== undefined && !Object.values(Currency).includes(data.currency as Currency)) ||
        (data.priceUnit !== undefined && !Object.values(PriceUnit).includes(data.priceUnit as PriceUnit)) ||
        (data.stockQuantity !== undefined && (!Number.isInteger(data.stockQuantity) || Number(data.stockQuantity) < 0)) ||
        (data.images !== undefined && (!Array.isArray(data.images) || data.images.some((image) => typeof image !== "string"))) ||
        (data.harvestRegion !== undefined && (typeof data.harvestRegion !== "string" || data.harvestRegion.length > 100)) ||
        (data.harvestTime !== undefined && (typeof data.harvestTime !== "string" || data.harvestTime.length > 100)) ||
        (data.blurHash !== undefined && (typeof data.blurHash !== "string" || data.blurHash.length > 60))) {
      throw new BadRequestException("بيانات المنتج الجديد غير مكتملة أو غير صالحة");
    }
    return data;
  }

  private validateImages(images: string[]): string[] {
    const publicBase = (process.env.R2_PUBLIC_URL ?? "https://cdn.qatfa.ye").replace(/\/$/, "");
    const base = new URL(publicBase);
    if (!Array.isArray(images) || images.length > 5 || images.some((url) => {
      if (typeof url !== "string" || url.length > 500) return true;
      try {
        const parsed = new URL(url);
        return parsed.origin !== base.origin || !parsed.pathname.startsWith("/products/");
      } catch {
        return true;
      }
    })) {
      throw new BadRequestException("صور العرض غير صالحة؛ يجب أن تكون ضمن مساحة صور المنتجات في التخزين المعتمد");
    }
    return images;
  }

  private mapSellerOffer(offer: Offer) {
    return {
      id: offer.id,
      targetType: offer.targetType,
      productId: offer.productId,
      createdProductId: offer.createdProductId,
      newProduct: offer.newProductData,
      offerType: offer.offerType,
      offerText: offer.offerText,
      originalPrice: Number(offer.originalPrice),
      offerPrice: Number(offer.offerPrice),
      currency: offer.currency,
      priceUnit: offer.priceUnit,
      images: offer.images ?? [],
      status: offer.status,
      adminNotes: offer.adminNotes,
      startsAt: offer.startsAt,
      expiresAt: offer.expiresAt,
      submittedAt: offer.submittedAt,
    };
  }

  private mapPublicOffer(offer: Offer) {
    const product = offer.product ?? offer.createdProduct;
    const snapshot = this.publicNewProduct(offer.newProductData);
    return {
      id: offer.id,
      productId: offer.productId ?? offer.createdProductId,
      offerType: offer.offerType,
      offerText: offer.offerText,
      originalPrice: Number(offer.originalPrice),
      offerPrice: Number(offer.offerPrice),
      currency: offer.currency,
      priceUnit: offer.priceUnit,
      images:
        offer.images && offer.images.length > 0
          ? offer.images
          : (product?.images ?? (snapshot?.images as string[] | undefined) ?? []),
      status: offer.status,
      startsAt: offer.startsAt,
      expiresAt: offer.expiresAt,
      store: offer.store
        ? {
            id: offer.store.id,
            storeName: offer.store.storeName,
            slug: offer.store.slug,
            stallNumber: offer.store.stallNumber,
            stallLandmark: offer.store.stallLandmark ?? null,
            marketName: offer.store.market?.nameAr ?? null,
            isVerifiedBadge: offer.store.isVerifiedBadge ?? false,
            isOpenNow: offer.store.isOpenNow ?? null,
            averageRating: offer.store.averageRating
              ? Number(offer.store.averageRating)
              : null,
          }
        : null,
      product: product
        ? {
            id: product.id,
            title: product.title,
            qatType: product.qatType,
            qualityGrade: product.qualityGrade,
            images: product.images,
            harvestRegion: product.harvestRegion ?? null,
            harvestTime: product.harvestTime ?? null,
            basePrice: Number(product.price),
            stockStatus: product.stockStatus,
          }
        : snapshot
          ? {
              id: null,
              basePrice: Number(offer.originalPrice),
              stockStatus: StockStatus.AVAILABLE,
              ...snapshot,
            }
          : null,
    };
  }

  private publicNewProduct(data: Record<string, unknown> | null) {
    if (!data) return null;
    return {
      title: data.title,
      qatType: data.qatType,
      qualityGrade: data.qualityGrade,
      images: data.images,
    };
  }

  private async invalidatePublicCache() {
    await this.redisService.delByPattern("feed:drops:*");
    await this.redisService.delByPattern("search:*");
    await this.redisService.delByPattern("product:*");
    await this.redisService.delByPattern("offers:*");
  }
}
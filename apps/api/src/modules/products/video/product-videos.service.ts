import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
  UnauthorizedException,
} from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { DataSource, In, LessThan, Repository } from "typeorm";
import { randomUUID } from "crypto";
import type { ProductVideoSummary } from "@qatfa/shared-types";
import { Product } from "../../../database/entities/product.entity";
import { ProductMedia } from "../../../database/entities/product-media.entity";
import { Store } from "../../../database/entities/store.entity";
import { RedisService } from "../../../common/redis/redis.service";
import { StorageService } from "../../storage/storage.service";
import { inspectMp4Buffer } from "./mp4-inspector.util";
import { VideoPlanLimits, VideoPolicyService } from "./video-policy.service";
import {
  CompleteVideoUploadDto,
  CreateVideoUploadSessionDto,
} from "../dto/video-upload.dto";

export interface VideoUploadSessionResponse {
  uploadId: string;
  uploadUrl: string;
  thumbnailUploadUrl: string | null;
  videoKey: string;
  thumbnailKey: string | null;
  plan: "FREE" | "PAID";
  maxDurationSeconds: number;
  maxFileSizeBytes: number;
  expiresAt: string;
}

export interface VideoValidationResult {
  durationMs: number;
  sizeBytes: number;
  mimeType: string;
  width: number | null;
  height: number | null;
  hasValidThumbnail: boolean;
}

@Injectable()
export class ProductVideosService {
  private readonly logger = new Logger(ProductVideosService.name);

  constructor(
    @InjectRepository(ProductMedia)
    private readonly mediaRepository: Repository<ProductMedia>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
    private readonly dataSource: DataSource,
    private readonly storageService: StorageService,
    private readonly videoPolicyService: VideoPolicyService,
    private readonly redisService: RedisService,
  ) {}

  async getSellerVideoPolicy(userId: string): Promise<VideoPlanLimits> {
    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store) {
      throw new UnauthorizedException("يجب امتلاك متجر للوصول إلى سياسة الفيديو");
    }
    return this.videoPolicyService.getLimitsForPlan(store.subscriptionPlan);
  }

  async createUploadSession(
    productId: string,
    userId: string,
    dto: CreateVideoUploadSessionDto,
  ): Promise<VideoUploadSessionResponse> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException("المنتج غير موجود");
    }

    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store || product.storeId !== store.id) {
      throw new ForbiddenException("غير مصرح لك برفع فيديو لهذا المنتج");
    }

    // تحديد الخطة والحدود حصرياً من قاعدة البيانات وإعدادات الخادم
    const limits = this.videoPolicyService.getLimitsForPlan(
      store.subscriptionPlan,
    );

    const mediaId = randomUUID();
    const videoKey = `products/${product.id}/videos/${mediaId}.mp4`;
    const includeThumb = dto.includeThumbnail !== false;
    const thumbnailKey = includeThumb
      ? `products/${product.id}/videos/${mediaId}.jpg`
      : null;

    const expiresAt = new Date(Date.now() + limits.sessionTtlSeconds * 1000);

    const media = this.mediaRepository.create({
      id: mediaId,
      productId: product.id,
      storeId: store.id,
      mediaType: "VIDEO",
      storageKey: videoKey,
      thumbnailKey,
      maxDurationSeconds: limits.maxDurationSeconds,
      maxFileSizeBytes: limits.maxFileSizeBytes,
      mimeType: "video/mp4",
      status: "PENDING_UPLOAD",
      expiresAt,
    });

    await this.mediaRepository.save(media);

    const cacheControl = "public, max-age=31536000, immutable";
    const videoPresign = await this.storageService.createPresignedPutUrlForKey({
      key: videoKey,
      contentType: "video/mp4",
      expiresInSeconds: limits.sessionTtlSeconds,
      cacheControl,
    });

    let thumbnailUploadUrl: string | null = null;
    if (thumbnailKey) {
      const thumbPresign =
        await this.storageService.createPresignedPutUrlForKey({
          key: thumbnailKey,
          contentType: "image/jpeg",
          expiresInSeconds: limits.sessionTtlSeconds,
          cacheControl,
        });
      thumbnailUploadUrl = thumbPresign.uploadUrl;
    }

    return {
      uploadId: media.id,
      uploadUrl: videoPresign.uploadUrl,
      thumbnailUploadUrl,
      videoKey,
      thumbnailKey,
      plan: limits.plan,
      maxDurationSeconds: limits.maxDurationSeconds,
      maxFileSizeBytes: limits.maxFileSizeBytes,
      expiresAt: expiresAt.toISOString(),
    };
  }

  async completeUpload(
    productId: string,
    userId: string,
    dto: CompleteVideoUploadDto,
  ): Promise<ProductVideoSummary> {
    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store) {
      throw new ForbiddenException("غير مصرح لك بتأكيد رفع الفيديو");
    }

    const media = await this.mediaRepository.findOne({
      where: { id: dto.uploadId },
    });
    if (!media || media.productId !== productId || media.storeId !== store.id) {
      throw new NotFoundException("جلسة الرفع غير موجودة أو غير مصرح بها");
    }

    // Idempotency: إذا كانت الجلسة مكتملة مسبقاً، نرجع النتيجة مباشرة دون إعادة المعالجة
    if (media.status === "READY") {
      return this.toVideoSummary(media);
    }

    if (media.status === "FAILED") {
      throw new BadRequestException(
        media.failureReason || "فشلت جلسة الرفع مسبقاً، يرجى إنشاء جلسة جديدة",
      );
    }

    if (media.expiresAt.getTime() < Date.now()) {
      await this.markFailed(media.id, "UPLOAD_SESSION_EXPIRED");
      throw new BadRequestException("انتهت صلاحية جلسة الرفع");
    }

    media.status = "UPLOADED";
    await this.mediaRepository.save(media);

    media.status = "VALIDATING";
    await this.mediaRepository.save(media);

    let validation: VideoValidationResult;
    try {
      validation = await this.validateUploadedObject(
        media,
        dto.hasThumbnail !== false,
      );
    } catch (err: any) {
      const reason = err?.message || "VIDEO_VALIDATION_FAILED";
      await this.markFailed(media.id, reason);
      // تنظيف الملف غير الصالح من R2 عند فشل التحقق
      await this.safeDeleteR2Object(media.storageKey);
      if (media.thumbnailKey) {
        await this.safeDeleteR2Object(media.thumbnailKey);
      }
      throw err;
    }

    const oldMediaKeysToDelete: string[] = [];
    const savedReady = await this.dataSource.transaction(async (manager) => {
      const repo = manager.getRepository(ProductMedia);
      const existingReady = await repo.find({
        where: {
          productId: media.productId,
          mediaType: "VIDEO",
          status: "READY",
        },
      });

      for (const old of existingReady) {
        if (old.id !== media.id) {
          oldMediaKeysToDelete.push(old.storageKey);
          if (old.thumbnailKey) {
            oldMediaKeysToDelete.push(old.thumbnailKey);
          }
          await repo.delete({ id: old.id });
        }
      }

      media.status = "READY";
      media.durationMs = validation.durationMs;
      media.sizeBytes = validation.sizeBytes;
      media.mimeType = validation.mimeType;
      media.width = validation.width;
      media.height = validation.height;
      if (!validation.hasValidThumbnail) {
        media.thumbnailKey = null;
      }
      media.failureReason = null;
      media.completedAt = new Date();
      return repo.save(media);
    });

    // حذف الفيديو القديم من R2 بعد نجاح التحويل في قاعدة البيانات
    for (const key of oldMediaKeysToDelete) {
      await this.safeDeleteR2Object(key);
    }

    await this.invalidateProductCaches(productId, store.id);
    return this.toVideoSummary(savedReady);
  }

  async deleteProductVideo(
    productId: string,
    userId: string,
  ): Promise<{ deleted: boolean }> {
    const product = await this.productRepository.findOne({
      where: { id: productId },
    });
    if (!product) {
      throw new NotFoundException("المنتج غير موجود");
    }

    const store = await this.storeRepository.findOne({ where: { userId } });
    if (!store || product.storeId !== store.id) {
      throw new ForbiddenException("غير مصرح لك بحذف فيديو هذا المنتج");
    }

    const readyItems = await this.mediaRepository.find({
      where: { productId, mediaType: "VIDEO", status: "READY" },
    });

    if (readyItems.length === 0) {
      return { deleted: false };
    }

    await this.mediaRepository.delete({
      id: In(readyItems.map((m) => m.id)),
    });

    for (const item of readyItems) {
      await this.safeDeleteR2Object(item.storageKey);
      if (item.thumbnailKey) {
        await this.safeDeleteR2Object(item.thumbnailKey);
      }
    }

    await this.invalidateProductCaches(productId, store.id);
    return { deleted: true };
  }

  async cleanupExpiredOrphanUploads(limit: number = 100): Promise<{
    cleanedCount: number;
  }> {
    const now = new Date();
    const expired = await this.mediaRepository.find({
      where: {
        status: In(["PENDING_UPLOAD", "UPLOADED", "FAILED"]),
        expiresAt: LessThan(now),
      },
      take: Math.min(Math.max(limit, 1), 500),
    });

    let cleanedCount = 0;
    for (const item of expired) {
      await this.safeDeleteR2Object(item.storageKey);
      if (item.thumbnailKey) {
        await this.safeDeleteR2Object(item.thumbnailKey);
      }
      await this.mediaRepository.delete({ id: item.id });
      cleanedCount += 1;
    }

    return { cleanedCount };
  }

  async findReadyVideosByProductIds(
    productIds: string[],
  ): Promise<Map<string, ProductVideoSummary>> {
    if (productIds.length === 0) {
      return new Map();
    }

    const rows = await this.mediaRepository.find({
      where: {
        productId: In(productIds),
        mediaType: "VIDEO",
        status: "READY",
      },
    });

    const map = new Map<string, ProductVideoSummary>();
    for (const row of rows) {
      map.set(row.productId, this.toVideoSummary(row));
    }
    return map;
  }

  toVideoSummary(media: ProductMedia): ProductVideoSummary {
    return {
      id: media.id,
      url: this.storageService.buildPublicUrl(media.storageKey),
      thumbnailUrl: media.thumbnailKey
        ? this.storageService.buildPublicUrl(media.thumbnailKey)
        : null,
      durationMs: media.durationMs ?? 0,
      sizeBytes: media.sizeBytes ?? 0,
      mimeType: media.mimeType,
      width: media.width ?? null,
      height: media.height ?? null,
    };
  }

  protected async validateUploadedObject(
    media: ProductMedia,
    expectThumbnail: boolean,
  ): Promise<VideoValidationResult> {
    const head = await this.storageService.headObject(media.storageKey);
    if (!head.exists) {
      throw new BadRequestException("لم يتم العثور على ملف الفيديو في التخزين السحابي");
    }

    const sizeBytes = head.contentLength ?? 0;
    if (sizeBytes <= 0 || sizeBytes > media.maxFileSizeBytes) {
      throw new BadRequestException(
        `حجم الفيديو (${sizeBytes} bytes) يتجاوز الحد المسموح (${media.maxFileSizeBytes} bytes)`,
      );
    }

    // قراءة أول 256KB للتحقق من ترويسات MP4 (ftyp + moov faststart)
    const initialChunkEnd = Math.min(sizeBytes - 1, 262143);
    const headerBuffer = await this.storageService.getObjectRange(
      media.storageKey,
      0,
      initialChunkEnd,
    );

    let inspected;
    try {
      inspected = inspectMp4Buffer(headerBuffer);
    } catch (err: any) {
      // إذا لم يكن moov في أول 256KB (ملف بدون faststart)، نحمل الملف الصغير كاملاً (<= 8MB)
      if (
        sizeBytes > 262144 &&
        typeof err?.message === "string" &&
        err.message.includes("moov")
      ) {
        const fullBuffer = await this.storageService.getObjectRange(
          media.storageKey,
          0,
          sizeBytes - 1,
        );
        inspected = inspectMp4Buffer(fullBuffer);
      } else {
        throw err;
      }
    }

    const maxAllowedMs = media.maxDurationSeconds * 1000 + 500;
    if (inspected.durationMs > maxAllowedMs) {
      throw new BadRequestException(
        `مدة الفيديو (${Math.ceil(inspected.durationMs / 1000)} ثانية) تتجاوز الحد المسموح لخطتك (${media.maxDurationSeconds} ثانية)`,
      );
    }

    if (
      inspected.videoCodec &&
      !inspected.videoCodec.toLowerCase().startsWith("avc")
    ) {
      throw new BadRequestException(
        `ترميز الفيديو (${inspected.videoCodec}) غير مدعوم، يجب استخدام H.264`,
      );
    }

    let hasValidThumbnail = false;
    if (expectThumbnail && media.thumbnailKey) {
      const thumbHead = await this.storageService.headObject(
        media.thumbnailKey,
      );
      if (
        thumbHead.exists &&
        (thumbHead.contentLength ?? 0) > 0 &&
        (thumbHead.contentLength ?? 0) <= 1024 * 1024
      ) {
        hasValidThumbnail = true;
      }
    }

    return {
      durationMs: inspected.durationMs,
      sizeBytes,
      mimeType: "video/mp4",
      width: inspected.width,
      height: inspected.height,
      hasValidThumbnail,
    };
  }

  private async markFailed(id: string, reason: string): Promise<void> {
    await this.mediaRepository.update(
      { id },
      {
        status: "FAILED",
        failureReason: reason.slice(0, 500),
      },
    );
  }

  private async safeDeleteR2Object(key: string): Promise<void> {
    try {
      await this.storageService.deleteObject(key);
    } catch (err: any) {
      this.logger.warn(
        `Failed to delete R2 object ${key}: ${err?.message ?? err}`,
      );
    }
  }

  private async invalidateProductCaches(
    productId: string,
    storeId: string,
  ): Promise<void> {
    await this.redisService.del(`product:${productId}`);
    await this.redisService.invalidateStore(storeId);
    const product = await this.productRepository.findOne({
      where: { id: productId },
      relations: ["store"],
    });
    if (product?.store?.marketId) {
      await this.redisService.invalidateMarket(product.store.marketId);
    }
  }
}

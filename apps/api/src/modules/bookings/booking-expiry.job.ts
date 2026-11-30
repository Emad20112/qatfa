import {
  Injectable,
  Logger,
  OnApplicationBootstrap,
  OnModuleDestroy,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { BookingsService } from "./bookings.service";

/**
 * جدولة إنهاء صلاحية طلبات الحجز (SENT/SEEN → EXPIRED) دون إضافة أي اعتمادية
 * جديدة (المشروع لا يستخدم @nestjs/schedule، ولن نضيف حزمة لمؤقّت واحد).
 *
 * ضوابط:
 *  - مُعطّل افتراضياً في بيئة الاختبار (setInterval قد يمنع خروج العملية)،
 *    ويُفعّل عبر BOOKING_EXPIRY_JOB_ENABLED=true عند الحاجة.
 *  - منع التداخل عبر راية داخلية.
 *  - يعمل على دفعات محدودة، والعملية idempotent، فتكرارها بين النسخ آمن.
 *  - `unref()` حتى لا يعيق المؤقّت إغلاق العملية.
 */
@Injectable()
export class BookingExpiryScheduler
  implements OnApplicationBootstrap, OnModuleDestroy
{
  private readonly logger = new Logger(BookingExpiryScheduler.name);
  private timer: NodeJS.Timeout | null = null;
  private running = false;

  private static readonly INTERVAL_MS = 10 * 60 * 1000;

  constructor(
    private readonly bookingsService: BookingsService,
    private readonly configService: ConfigService,
  ) {}

  onApplicationBootstrap(): void {
    const nodeEnv = String(
      this.configService.get<string>("NODE_ENV") ?? process.env.NODE_ENV ?? "",
    ).toLowerCase();
    const explicit = String(
      this.configService.get<string>("BOOKING_EXPIRY_JOB_ENABLED") ??
        process.env.BOOKING_EXPIRY_JOB_ENABLED ??
        "",
    ).toLowerCase();

    const enabled =
      explicit === "true" || (explicit !== "false" && nodeEnv !== "test");

    if (!enabled) {
      this.logger.log("جدولة إنهاء صلاحية الطلبات معطّلة في هذه البيئة");
      return;
    }

    this.timer = setInterval(() => {
      void this.tick();
    }, BookingExpiryScheduler.INTERVAL_MS);
    // لا يُبقي المؤقّت العملية حيّة عند الإغلاق.
    this.timer.unref?.();
    this.logger.log(
      `جدولة إنهاء صلاحية الطلبات مفعّلة كل ${BookingExpiryScheduler.INTERVAL_MS / 60000} دقيقة`,
    );
  }

  onModuleDestroy(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
  }

  /** تنفيذ دورة واحدة — مكشوفة للاستدعاء اليدوي/الاختبارات. */
  async tick(): Promise<{ expired: number }> {
    if (this.running) return { expired: 0 };
    this.running = true;
    try {
      return await this.bookingsService.expireOverdue();
    } catch (error: any) {
      this.logger.warn(`فشل إنهاء صلاحية الطلبات: ${error?.message ?? error}`);
      return { expired: 0 };
    } finally {
      this.running = false;
    }
  }
}

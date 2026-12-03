import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import Redis, { RedisOptions } from "ioredis";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfter: number;
  total: number;
}

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
  private isConnected = false;
  private isConfigured = false;

  // مخزن احتياطي في الذاكرة لبيئة الاختبارات المعزولة (Isolated Unit Tests Fallback)
  private readonly memoryRateLimitMap = new Map<
    string,
    { count: number; expiresAt: number }
  >();
  private readonly memoryStorageMap = new Map<
    string,
    { value: string; expiresAt: number }
  >();

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    // إن لم يُضبط REDIS_HOST صراحةً فلا نحاول الاتصال بـ localhost داخل بيئة
    // serverless: محاولة فاشلة لكل نسخة تُضيف زمن إقلاع لا فائدة منه.
    // RedisService يملك أصلاً fallback في الذاكرة، فالتعطيل آمن وظيفياً.
    const configuredHost = this.configService.get<string>("REDIS_HOST");
    this.isConfigured = !!configuredHost;
    if (!configuredHost) {
      this.logger.log(
        "REDIS_HOST غير مضبوط — العمل بذاكرة احتياطية محلية (بدون Redis)",
      );
      return;
    }

    const host = configuredHost;
    const port = parseInt(
      this.configService.get<string>("REDIS_PORT", "6379"),
      10,
    );
    const password = this.configService.get<string>("REDIS_PASSWORD", undefined);

    const options: RedisOptions = {
      host,
      port,
      password: password && password.length > 0 ? password : undefined,
      lazyConnect: true,
      maxRetriesPerRequest: 1,
      connectTimeout: 2000,
      retryStrategy: (times) => {
        if (times > 3) {
          return null;
        }
        return Math.min(times * 500, 2000);
      },
    };

    try {
      this.client = new Redis(options);

      this.client.on("connect", () => {
        this.isConnected = true;
        this.logger.log(`⚡ متصل بنجاح بخادم Redis على: ${host}:${port}`);
      });

      this.client.on("error", (err) => {
        this.isConnected = false;
        this.logger.warn(
          `⚠️ تعذر الاتصال بـ Redis (${err.message}) - سيتم التراجع للوضع الاحتياطي`,
        );
      });

      this.client.on("close", () => {
        this.isConnected = false;
      });

      this.client.connect().catch((err) => {
        this.logger.warn(`⚠️ فشل الاتصال الأولي بـ Redis (${err.message})`);
      });
    } catch (err: any) {
      this.logger.warn(`⚠️ استثناء عند تهيئة عميل Redis: ${err.message}`);
    }
  }

  async onModuleDestroy() {
    if (this.client) {
      try {
        await this.client.quit();
      } catch {
        // تجاهل أخطاء الإغلاق
      }
    }
  }

  get isReady(): boolean {
    return this.isConnected && this.client !== null && this.client.status === "ready";
  }

  /**
   * هل تم تهيئة Redis أصلاً (REDIS_HOST مضبوط)؟
   * يُستخدم لتقرير ما إذا كان مسموحاً بتطبيق سياسة Fail-Closed:
   * إذا لم يُضبط Redis إطلاقاً فلا معنى لحظر كل المستخدمين، لأن التخزين
   * الاحتياطي في الذاكرة يعمل بكفاءة محدودة بدلاً من الانقطاع الكامل.
   */
  get hasConfiguredBackend(): boolean {
    return this.isConfigured;
  }

  getClient(): Redis | null {
    return this.client;
  }

  /**
   * نافذة ثابتة (Fixed Window) تُحسب من حدّ النافذة نفسها (Window Boundary) وليس
   * من أول طلب. السبب: الحساب من أول طلب يجعل الضحية محظورة طوال نافذة كاملة
   * بعد أول طلب، فيصبح البند حظراً دائماً بالتكرار (أي طلب بعد الحدّ يُعيد تجديده).
   */
  private static windowBucketMs(windowSeconds: number): number {
    const windowMs = Math.max(1, windowSeconds) * 1000;
    return Math.floor(Date.now() / windowMs) * windowMs + windowMs;
  }

  /**
   * تنفيذ فحص وتحديد معدل الطلبات بصورة ذرية (Atomic Rate Limiter) عبر Redis Lua Script
   * @param key مفتاح القيد (مثل الهاتف أو الـ IP)
   * @param limit الحد الأقصى المسموح للطلبات
   * @param windowSeconds نافذة التقييد بالثواني
   * @param failOpen عند تعذر الوصول لـ Redis: هل يُسمح بالمرور (true) أم يُمنع (false)؟
   *        الافتراضي failOpen=true حتى لا يتحول عطل Redis إلى حظر كامل للمستخدمين.
   *        للعمليات الحساسة ضد التخمين (verify-otp) مرّر false لتطبيق Fail-Closed.
   */
  async rateLimit(
    key: string,
    limit: number,
    windowSeconds: number,
    failOpen = true,
  ): Promise<RateLimitResult> {
    const isTest = process.env.NODE_ENV === "test";

    // إذا كان Redis متصلاً وجاهزاً: تنفيذ سكربت Lua الذري
    if (this.isReady && this.client) {
      try {
        // Lua script لضمان المعاملة الذرية (Atomic Execution):
        // 1. زيادة العداد
        // 2. إذا كان أول طلب، ضبط الـ TTL
        // 3. إرجاع العداد والوقت المتبقي
        const luaScript = `
          local current = redis.call('INCR', KEYS[1])
          if tonumber(current) == 1 then
            redis.call('EXPIRE', KEYS[1], ARGV[1])
          end
          local ttl = redis.call('TTL', KEYS[1])
          return { current, ttl }
        `;

        const res = (await this.client.eval(
          luaScript,
          1,
          key,
          windowSeconds.toString(),
        )) as [number, number];

        const count = Number(res[0]);
        const ttl = Number(res[1]) > 0 ? Number(res[1]) : windowSeconds;

        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAfter: ttl,
          total: count,
        };
      } catch (err: any) {
        this.logger.error(`فشل استدعاء Redis RateLimit: ${err.message}`);
        if (!failOpen && !isTest) {
          return {
            allowed: false,
            remaining: 0,
            resetAfter: windowSeconds,
            total: limit + 1,
          };
        }
      }
    }

    // إذا تعذر الوصول لـ Redis وكانت العملية حساسة وتستوجب Fail-Closed
    if (!failOpen && !isTest) {
      this.logger.warn(`تعذر الاتصال بـ Redis وتطبيق سياسة Fail-Closed للمفتاح ${key}`);
      return {
        allowed: false,
        remaining: 0,
        resetAfter: windowSeconds,
        total: limit + 1,
      };
    }

    // وضع الذاكرة التراجعي لبيئة الاختبارات والتطوير الخفيف
    const now = Date.now();
    const entry = this.memoryRateLimitMap.get(key);

    if (!entry || entry.expiresAt <= now) {
      this.memoryRateLimitMap.set(key, {
        count: 1,
        expiresAt: RedisService.windowBucketMs(windowSeconds),
      });
      return {
        allowed: true,
        remaining: Math.max(0, limit - 1),
        resetAfter: Math.max(
          1,
          Math.ceil((RedisService.windowBucketMs(windowSeconds) - now) / 1000),
        ),
        total: 1,
      };
    }

    // لا نمدد النافذة: الطلبات الزائدة لا تُعيد ضبط وقت التصفير
    entry.count += 1;
    const remainingTtl = Math.max(1, Math.ceil((entry.expiresAt - now) / 1000));
    return {
      allowed: entry.count <= limit,
      remaining: Math.max(0, limit - entry.count),
      resetAfter: remainingTtl,
      total: entry.count,
    };
  }

  /**
   * حفظ جلسة أو قيمة مع مدة انتهاء صلاحية محددة
   */
  async setWithTtl(key: string, value: any, ttlSeconds: number): Promise<boolean> {
    const payload = typeof value === "string" ? value : JSON.stringify(value);
    if (this.isReady && this.client) {
      try {
        await this.client.set(key, payload, "EX", ttlSeconds);
        return true;
      } catch (err: any) {
        this.logger.debug(`فشل setWithTtl على Redis: ${err.message}`);
      }
    }

    // Fallback للذاكرة
    this.memoryStorageMap.set(key, {
      value: payload,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
    return true;
  }

  /**
   * جلب جلسة أو قيمة مؤقتة
   */
  async getWithTtl<T = any>(key: string): Promise<T | null> {
    if (this.isReady && this.client) {
      try {
        const data = await this.client.get(key);
        if (!data) return null;
        try {
          return JSON.parse(data) as T;
        } catch {
          return data as unknown as T;
        }
      } catch (err: any) {
        this.logger.debug(`فشل getWithTtl على Redis: ${err.message}`);
      }
    }

    // Fallback للذاكرة
    const entry = this.memoryStorageMap.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= Date.now()) {
      this.memoryStorageMap.delete(key);
      return null;
    }
    try {
      return JSON.parse(entry.value) as T;
    } catch {
      return entry.value as unknown as T;
    }
  }

  async get<T = any>(key: string): Promise<T | null> {
    return this.getWithTtl<T>(key);
  }

  async set(key: string, value: any, ttlSeconds?: number): Promise<void> {
    if (ttlSeconds && ttlSeconds > 0) {
      await this.setWithTtl(key, value, ttlSeconds);
      return;
    }
    const payload = typeof value === "string" ? value : JSON.stringify(value);
    if (this.isReady && this.client) {
      try {
        await this.client.set(key, payload);
      } catch (err: any) {
        this.logger.debug(`فشل كتابة الكاش للمفتاح ${key}: ${err.message}`);
      }
    }
  }

  async del(key: string): Promise<void> {
    this.memoryStorageMap.delete(key);
    this.memoryRateLimitMap.delete(key);
    if (!this.isReady || !this.client) return;
    try {
      await this.client.del(key);
    } catch (err: any) {
      this.logger.debug(`فشل حذف الكاش للمفتاح ${key}: ${err.message}`);
    }
  }

  async delByPattern(pattern: string): Promise<void> {
    if (!this.isReady || !this.client) return;
    try {
      const stream = this.client.scanStream({
        match: pattern,
        count: 100,
      });

      stream.on("data", async (keys: string[]) => {
        if (keys.length > 0 && this.client) {
          const pipeline = this.client.pipeline();
          keys.forEach((key) => pipeline.del(key));
          await pipeline.exec();
        }
      });
    } catch (err: any) {
      this.logger.debug(`فشل حذف الكاش بالنمط ${pattern}: ${err.message}`);
    }
  }

  async invalidateMarket(marketId: number): Promise<void> {
    await this.delByPattern(`feed:*:${marketId}:*`);
    await this.delByPattern(`search:*:${marketId}:*`);
    await this.delByPattern(`market:${marketId}:*`);
    this.logger.debug(`تم إبطال كاش السوق [${marketId}] بنجاح`);
  }

  async invalidateStore(storeId: string): Promise<void> {
    await this.del(`store:${storeId}`);
    await this.delByPattern(`store:${storeId}:*`);
  }
}

import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { Redis } from "@upstash/redis";
import {
  InvalidUpstashConfigError,
  describeUpstashConfig,
  isUpstashConfigured,
  readUpstashConfig,
} from "./upstash.config";

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetAfter: number;
  total: number;
}

export interface RedisHealthResult {
  status: "UP" | "DOWN" | "DISABLED";
  latencyMs: number | null;
  error?: string;
}

/**
 * سكربت Rate Limiting الذري — نفس منطق Lua السابق على TCP، مطبَّق عبر Upstash REST:
 *  1. INCR للعداد
 *  2. ضبط TTL عند أول طلب فقط (النافذة لا تُمَدّ بالطلبات الزائدة)
 *  3. إرجاع [count, ttl]
 */
const RATE_LIMIT_SCRIPT = `
  local current = redis.call('INCR', KEYS[1])
  if tonumber(current) == 1 then
    redis.call('EXPIRE', KEYS[1], ARGV[1])
  end
  local ttl = redis.call('TTL', KEYS[1])
  return { current, ttl }
`;

const SCAN_BATCH_SIZE = 100;

@Injectable()
export class RedisService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(RedisService.name);
  private client: Redis | null = null;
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

  /**
   * Serverless (Vercel): عند تعذر الوصول إلى Upstash داخل مهلة قصيرة نُعلّق
   * المحاولات مؤقتاً بدل أن تعلق كل طلب على مهلة الشبكة، ثم نعيد المحاولة.
   */
  private circuitOpenUntil = 0;
  private static readonly CIRCUIT_COOLDOWN_MS = 15_000;

  constructor(private readonly configService: ConfigService) {}

  onModuleInit() {
    const env = this.resolveEnv();
    this.isConfigured = isUpstashConfigured(env);

    if (!this.isConfigured) {
      // لم يُضبط أي من المتغيرين: لا نحاول الاتصال. التطبيق يعمل بذاكرة
      // احتياطية محلية — صالح لبيئة الاختبارات والتطوير، لا للإنتاج.
      if (process.env.NODE_ENV === "production") {
        this.logger.error(
          "UPSTASH_REDIS_REST_URL/TOKEN غير مضبوطين — Rate Limiting وحالات OTP ستعمل بذاكرة محلية لكل نسخة (غير آمن للإنتاج)",
        );
      } else {
        this.logger.log(
          "Upstash Redis غير مضبوط — العمل بذاكرة احتياطية محلية (NODE_ENV!=production)",
        );
      }
      return;
    }

    try {
      const config = readUpstashConfig(env);
      this.client = new Redis({
        url: config.url,
        token: config.token,
        // Keep-Alive على مستوى fetch يقلل زمن TLS handshake في النسخ الدافئة.
        keepAlive: true,
        // محاولة واحدة فقط: الطلبات المتأخرة أسوأ من فشل سريع في Serverless.
        retry: { retries: 1, backoff: (attempt) => Math.min(attempt * 50, 200) },
      });
      const { urlHost } = describeUpstashConfig(env);
      this.logger.log(`⚡ Upstash Redis مُهيأ (REST/HTTPS) — ${urlHost ?? "host-unparsed"}`);
    } catch (err: any) {
      // عنوان/توكن مضبوط لكنه ناقص أو خاطئ: خطأ إعداد. في الإنتاج يجب أن يوقف
      // التشغيل بدل أن ينكسر الحد الأمني للمعدل صامتاً.
      this.client = null;
      const message =
        err instanceof InvalidUpstashConfigError
          ? err.message
          : `فشل تهيئة عميل Upstash Redis: ${err?.message ?? "خطأ غير معروف"}`;
      if (process.env.NODE_ENV === "production") {
        this.logger.error(message);
        throw new Error(message);
      }
      this.logger.warn(`${message} — تراجع للذاكرة المحلية في بيئة التطوير`);
    }
  }

  async onModuleDestroy() {
    // Upstash REST بلا اتصال دائم: لا شيء يُغلق. نُفرّغ المرجع فقط.
    this.client = null;
  }

  /**
   * نقرأ الإعداد من ConfigService (الذي يقرأ .env) مع الرجوع إلى process.env.
   * Upstash الرسمي يقرأ process.env فقط، لذا نوحّد المصدر هنا.
   */
  private resolveEnv(): NodeJS.ProcessEnv {
    const env: NodeJS.ProcessEnv = { ...process.env };
    const url = this.configService?.get?.<string>("UPSTASH_REDIS_REST_URL");
    const token = this.configService?.get?.<string>("UPSTASH_REDIS_REST_TOKEN");
    if (typeof url === "string") env.UPSTASH_REDIS_REST_URL = url;
    if (typeof token === "string") env.UPSTASH_REDIS_REST_TOKEN = token;
    return env;
  }

  private isCircuitOpen(): boolean {
    return this.circuitOpenUntil > Date.now();
  }

  private openCircuit(): void {
    this.circuitOpenUntil = Date.now() + RedisService.CIRCUIT_COOLDOWN_MS;
  }

  /**
   * تنفيذ عملية على Upstash مع مهلة قصيرة وتفعيل الدائرة عند الفشل.
   * لا يُسجَّل الأمر أو القيم — فقط اسم العملية والرسالة.
   */
  private async execute<T>(
    operation: string,
    fn: (client: Redis) => Promise<T>,
  ): Promise<T> {
    const client = this.client;
    if (!client) {
      throw new Error("UPSTASH_NOT_CONFIGURED");
    }
    if (this.isCircuitOpen()) {
      throw new Error("UPSTASH_CIRCUIT_OPEN");
    }
    try {
      return await fn(client);
    } catch (err: any) {
      this.openCircuit();
      this.logger.warn(`Upstash: فشل ${operation}: ${err?.message ?? String(err)}`);
      throw err;
    }
  }

  /** هل يوجد عميل Upstash مُهيأ؟ (تشير إلى "مضبوط" لا إلى "متصل" — REST بلا اتصال) */
  get isReady(): boolean {
    return this.client !== null && !this.isCircuitOpen();
  }

  /**
   * هل تم ضبط Upstash في البيئة؟ يُستخدم لتقرير ما إذا كان مسموحاً بتطبيق
   * سياسة Fail-Closed للعمليات الحساسة.
   */
  get hasConfiguredBackend(): boolean {
    return this.isConfigured;
  }

  /** العميل الخام — للفحوصات التشغيلية والصيانة فقط، لا لمنطق الأعمال. */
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

    // إن كان Upstash مضبوطاً: تنفيذ سكربت Lua الذري عبر REST (نفس السلوك السابق)
    if (this.client) {
      try {
        const res = await this.execute("rateLimit", (client) =>
          client.eval<[string], [number, number]>(
            RATE_LIMIT_SCRIPT,
            [key],
            [String(Math.max(1, Math.floor(windowSeconds)))],
          ),
        );

        const count = Number(res?.[0] ?? 0);
        const rawTtl = Number(res?.[1] ?? 0);
        const ttl = rawTtl > 0 ? rawTtl : Math.max(1, windowSeconds);

        return {
          allowed: count <= limit,
          remaining: Math.max(0, limit - count),
          resetAfter: ttl,
          total: count,
        };
      } catch {
        // فشل الاتصال/السكربت: نطبق السياسة المطلوبة أو نتراجع للذاكرة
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

    // إذا تعذر الوصول لـ Upstash وكانت العملية حساسة وتستوجب Fail-Closed
    if (!this.client && !failOpen && !isTest) {
      this.logger.warn(`تعذر الاتصال بـ Upstash وتطبيق سياسة Fail-Closed للمفتاح ${key}`);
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
   * حفظ جلسة أو قيمة مع مدة انتهاء صلاحية محددة (TTL بالثواني)
   */
  async setWithTtl(key: string, value: any, ttlSeconds: number): Promise<boolean> {
    const payload = typeof value === "string" ? value : JSON.stringify(value);
    const ttl = Math.max(1, Math.floor(ttlSeconds));
    if (this.client) {
      try {
        await this.execute("setWithTtl", (client) =>
          client.set(key, payload, { ex: ttl }),
        );
        return true;
      } catch {
        // نُسقط للذاكرة
      }
    }

    // Fallback للذاكرة
    this.memoryStorageMap.set(key, {
      value: payload,
      expiresAt: Date.now() + ttl * 1000,
    });
    return true;
  }

  /**
   * جلب جلسة أو قيمة مؤقتة
   */
  async getWithTtl<T = any>(key: string): Promise<T | null> {
    if (this.client) {
      try {
        const data = await this.execute("getWithTtl", (client) =>
          client.get(key),
        );
        if (data === null || data === undefined) return null;
        // Upstash قد يفكّ التسلسل تلقائياً لبعض القيم؛ نتعامل مع الحالتين.
        if (typeof data !== "string") return data as T;
        try {
          return JSON.parse(data) as T;
        } catch {
          return data as unknown as T;
        }
      } catch {
        // نُسقط للذاكرة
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
    if (!this.client) return;
    try {
      await this.execute("set", (client) => client.set(key, payload));
    } catch {
      // الكتابة بلا TTL ميزة تسريع فقط — لا تُفشل الطلب
    }
  }

  async del(key: string): Promise<void> {
    this.memoryStorageMap.delete(key);
    this.memoryRateLimitMap.delete(key);
    if (!this.client) return;
    try {
      await this.execute("del", (client) => client.del(key));
    } catch {
      // الإبطال فشل: TTL سيحمي من بقاء البيانات المؤقتة طويلاً
    }
  }

  /**
   * حذف كل المفاتيح المطابقة لنمط SCAN (بلا KEYS — لا نحجب الخادم).
   * Upstash REST لا يدعم القنوات (streams) لـ SCAN، لذلك نستخدم دورات
   * SCAN صريحة ثم DEL دفعي.
   */
  async delByPattern(pattern: string): Promise<void> {
    if (!this.client) return;
    try {
      await this.execute("delByPattern", async (client) => {
        let cursor = "0";
        do {
          const [next, keys] = await client.scan(cursor, {
            match: pattern,
            count: SCAN_BATCH_SIZE,
          });
          if (keys.length > 0) {
            await client.del(...keys);
          }
          cursor = String(next);
        } while (cursor !== "0");
      });
    } catch {
      // الإبطال غير القاتل — TTL يضمن تقادم البيانات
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

  // ---------------------------------------------------------------------------
  // فحص الاتصال (Health Check) — يُستخدم من /system/readiness
  // ---------------------------------------------------------------------------

  /**
   * تنفيذ PING ومقارنة زمن الاستجابة. لا يعتمد على مفاتيح أو قيم حقيقية،
   * ولا يكشف أي سر عند الفشل.
   */
  async checkHealth(): Promise<RedisHealthResult> {
    if (!this.client) {
      return { status: "DISABLED", latencyMs: null };
    }
    const started = Date.now();
    try {
      const pong = await this.execute("ping", (client) => client.ping());
      if (String(pong ?? "").toUpperCase() !== "PONG") {
        return {
          status: "DOWN",
          latencyMs: Date.now() - started,
          error: "رد غير متوقع من Upstash",
        };
      }
      return { status: "UP", latencyMs: Date.now() - started };
    } catch (err: any) {
      return {
        status: "DOWN",
        latencyMs: Date.now() - started,
        error: err?.message ?? "فشل الاتصال بـ Upstash",
      };
    }
  }
}

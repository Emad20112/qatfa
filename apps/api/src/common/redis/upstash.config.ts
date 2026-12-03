/**
 * إعداد اتصال Upstash Redis (REST) — المصدر الوحيد للحقيقة.
 *
 * Upstash REST يعمل بلا اتصال دائم (Connectionless) عبر HTTPS، وهو النمط الصحيح
 * لـ Vercel Serverless: لا Keep-Alive لـ TCP، ولا إعادة اتصال لكل نسخة Lambda.
 *
 * متغيرات البيئة المطلوبة:
 *  - UPSTASH_REDIS_REST_URL
 *  - UPSTASH_REDIS_REST_TOKEN
 */

export interface UpstashConfig {
  url: string;
  token: string;
}

const URL_ENV_KEY = "UPSTASH_REDIS_REST_URL";
const TOKEN_ENV_KEY = "UPSTASH_REDIS_REST_TOKEN";

export class InvalidUpstashConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidUpstashConfigError";
  }
}

/**
 * هل عُيّن لأحد المتغيرين أي قيمة (ولو مسافات)؟ يميّز "غير مضبوط إطلاقاً"
 * عن "مضبوط لكنه ناقص/خاطئ" — الثاني خطأ إعداد لا يجوز إخفاؤه.
 */
export function isUpstashConfigured(env: NodeJS.ProcessEnv = process.env): boolean {
  const url = env[URL_ENV_KEY];
  const token = env[TOKEN_ENV_KEY];
  return Boolean((url && url.trim()) || (token && token.trim()));
}

/**
 * حالة إعداد Upstash بدون أسرار — آمنة للتسجيل والتشخيص.
 * لا تحتوي أبداً على التوكن أو عنوان الـ URL الكامل.
 */
export function describeUpstashConfig(env: NodeJS.ProcessEnv = process.env): {
  configured: boolean;
  urlHost: string | null;
} {
  const rawUrl = (env[URL_ENV_KEY] ?? "").trim();
  let urlHost: string | null = null;
  if (rawUrl) {
    try {
      urlHost = new URL(rawUrl).host || null;
    } catch {
      urlHost = null;
    }
  }
  return { configured: isUpstashConfigured(env), urlHost };
}

/**
 * تحقق صارم من الإعداد. يُستدعى عند إقلاع التطبيق في الإنتاج/dev،
 * وفي كل الأحوال قبل استخدام العميل.
 *
 * @throws InvalidUpstashConfigError برسائل توضح *المتغير الناقص* فقط بلا كشف قيمته.
 */
export function readUpstashConfig(env: NodeJS.ProcessEnv = process.env): UpstashConfig {
  const url = (env[URL_ENV_KEY] ?? "").trim();
  const token = (env[TOKEN_ENV_KEY] ?? "").trim();

  const missing: string[] = [];
  if (!url) missing.push(URL_ENV_KEY);
  if (!token) missing.push(TOKEN_ENV_KEY);
  if (missing.length > 0) {
    throw new InvalidUpstashConfigError(
      `إعداد Upstash Redis ناقص: ${missing.join(", ")} غير مضبوط. ` +
        `أضف متغيرات البيئة إلى .env محلياً وإلى إعدادات مشروع Vercel في الإنتاج.`,
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    throw new InvalidUpstashConfigError(
      `${URL_ENV_KEY} ليس عنواناً صالحاً — يجب أن يبدأ بـ https:// وينتهي بنطاق upstash.io.`,
    );
  }
  if (parsed.protocol !== "https:") {
    throw new InvalidUpstashConfigError(
      `${URL_ENV_KEY} يجب أن يستخدم https (Upstash REST لا يقبل اتصالاً غير مشفر).`,
    );
  }

  return { url, token };
}

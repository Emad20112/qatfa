/**
 * أداة مركزية لتنقية وحجب البيانات الحساسة (Centralized Redaction & Masking Utility)
 * تضمن عدم تسريب أرقام الهواتف الكاملة أو كلمات المرور أو رموز التحقق أو التوكنات في السجلات.
 */

const SENSITIVE_KEYS = new Set([
  "otp",
  "code",
  "demootp",
  "token",
  "accesstoken",
  "refreshtoken",
  "password",
  "passwordhash",
  "passcode",
  "adminpasscode",
  "secret",
  "jwtsecret",
  "authorization",
  "cookie",
  "creditcard",
  "cvv",
]);

/**
 * إخفاء رقم الهاتف لإتاحة عرضه في السجلات التشغيلية دون انتهاك الخصوصية
 * مثال: +967771234567 -> +967 77***4567
 */
export function maskPhoneNumber(phone?: string | null): string {
  if (!phone) return "[NO_PHONE]";
  const cleaned = phone.replace(/\s+/g, "");
  if (cleaned.length <= 6) {
    return "***";
  }

  // إذا كان رقماً يمنياً بصيغة دولية (+967XXXXXXXXX)
  if (cleaned.startsWith("+967") && cleaned.length >= 13) {
    const prefix = cleaned.substring(0, 7); // +96777
    const suffix = cleaned.substring(cleaned.length - 4); // 4567
    return `${prefix}***${suffix}`;
  }

  // أي رقم هاتف عام
  const start = cleaned.substring(0, Math.min(4, Math.floor(cleaned.length / 3)));
  const end = cleaned.substring(cleaned.length - Math.min(4, Math.floor(cleaned.length / 3)));
  return `${start}***${end}`;
}

/**
 * حجب وتنقية كائن أو مصفوفة من أي مفاتيح حساسة بصورة عميقة (Deep Redaction)
 */
export function redactSensitiveData<T = any>(data: T, depth = 0): T {
  if (depth > 10 || data === null || data === undefined) {
    return data;
  }

  if (typeof data === "string") {
    return data;
  }

  if (Array.isArray(data)) {
    return data.map((item) => redactSensitiveData(item, depth + 1)) as unknown as T;
  }

  if (typeof data === "object") {
    const sanitized: Record<string, any> = {};
    for (const [key, value] of Object.entries(data)) {
      const lowerKey = key.toLowerCase();
      if (SENSITIVE_KEYS.has(lowerKey)) {
        sanitized[key] = "[REDACTED]";
      } else if (lowerKey === "phonenumber" || lowerKey === "phone") {
        sanitized[key] = typeof value === "string" ? maskPhoneNumber(value) : value;
      } else if (typeof value === "object" && value !== null) {
        sanitized[key] = redactSensitiveData(value, depth + 1);
      } else {
        sanitized[key] = value;
      }
    }
    return sanitized as T;
  }

  return data;
}

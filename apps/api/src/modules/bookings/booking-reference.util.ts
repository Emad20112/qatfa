import { randomBytes } from "crypto";

/**
 * توليد كود مرجعي فريد لطلب الحجز: `QTF-YYYY-XXXXXX`.
 *
 * لماذا لا نشتقه من product.id؟ لأن كل ضغطات الحجز على نفس القطفة كانت ستنتج
 * الكود ذاته، فلا يمكن التتبّع. هنا نستخدم CSPRNG + Base32 بلا حروف ملتبسة.
 */
const BASE32_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // بلا I/O/0/1

export function generateBookingReferenceCode(now = new Date()): string {
  // 6 أحرف × 5 بت = 30 بت عشوائية (أكثر من مليار احتمال) مع قيد UNIQUE في DB.
  const bytes = randomBytes(6);
  let suffix = "";
  for (let i = 0; i < 6; i += 1) {
    suffix += BASE32_ALPHABET[bytes[i] % BASE32_ALPHABET.length];
  }
  return `QTF-${now.getUTCFullYear()}-${suffix}`;
}

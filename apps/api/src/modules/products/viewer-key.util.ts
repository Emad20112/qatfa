import { createHash } from "crypto";

/**
 * بصمة زائر مجهولة لمشاهدات المنتج — لا تُخزَّن أي هوية خام.
 *
 * - مستخدم مسجّل: hash(userId) — يمنع تكرار المشاهدة لنفس الحساب.
 * - زائر: hash(ip + user-agent) — يمنع تضخيم المشاهدات من نفس الجهاز.
 *
 * تُضاف بادئة نطاق + مفتاح سري اختياري لمنع الهجوم بالقواميس على الـ hash
 * (نفس المفهوم المطبّق في session.ipHash).
 */
export function computeViewerKey(input: {
  userId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
  secret?: string;
}): string {
  const raw = input.userId
    ? `user:${input.userId}`
    : `guest:${input.ip ?? "unknown"}|${input.userAgent ?? "unknown"}`;
  return createHash("sha256")
    .update(`${input.secret ?? "qatfa-viewer"}|${raw}`)
    .digest("hex")
    .slice(0, 64);
}

/** بصمة IP للـ lead_clicks (حقل ip_hash varchar(64)). */
export function computeIpHash(
  ip?: string | null,
  secret?: string,
): string | null {
  if (!ip) return null;
  return createHash("sha256")
    .update(`${secret ?? "qatfa-viewer"}|ip:${ip}`)
    .digest("hex")
    .slice(0, 64);
}

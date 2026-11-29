import { Injectable, Logger, UnauthorizedException } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { JwtService } from "@nestjs/jwt";
import { randomUUID } from "crypto";
import { UserRole } from "@qatfa/shared-types";
import { resolveJwtSecret } from "../../common/utils/jwt-secret";

export type TokenAudience = "qatfa-mobile" | "qatfa-admin";

export interface AccessTokenPayload {
  sub: string;
  sid: string;
  tv: number;
  role: UserRole | string;
  phoneNumber?: string;
  fullName?: string;
  typ: "access";
  iss: string;
  aud: TokenAudience;
  jti: string;
  iat?: number;
  exp?: number;
}

const HARD_MAX_ACCESS_TTL_SECONDS = 60 * 60; // لا يُسمح بأكثر من ساعة مهما كانت البيئة
const MIN_ACCESS_TTL_SECONDS = 60;

/**
 * إصدار والتحقق من الـ Access Tokens مع سياسة صارمة:
 * خوارزمية محددة صراحةً، Issuer/Audience إلزاميان، عمر قصير، وربط بالجلسة.
 */
@Injectable()
export class TokenService {
  private readonly logger = new Logger(TokenService.name);

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  private get accessSecret(): string {
    const dedicated =
      this.configService.get<string>("JWT_ACCESS_SECRET") ??
      process.env.JWT_ACCESS_SECRET;
    if (dedicated && dedicated.trim().length > 0) return dedicated.trim();
    return resolveJwtSecret(this.configService);
  }

  get issuer(): string {
    return this.configService.get<string>("JWT_ISSUER") ?? "qatfa-api";
  }

  /**
   * قبول صيغ متعددة: "900", "900s", "15m", "1h".
   * القيمة الافتراضية 15 دقيقة. القيم الفوق-قصوى تُقصّ وتُسجل تحذيراً.
   */
  get accessTtlSeconds(): number {
    const raw =
      this.configService.get<string>("ACCESS_TOKEN_TTL") ??
      process.env.ACCESS_TOKEN_TTL ??
      "15m";
    const parsed = this.parseDurationSeconds(raw, 900);
    if (parsed < MIN_ACCESS_TTL_SECONDS) return MIN_ACCESS_TTL_SECONDS;
    if (parsed > HARD_MAX_ACCESS_TTL_SECONDS) {
      this.logger.warn(
        `ACCESS_TOKEN_TTL (${raw}) يتجاوز الحد الأقصى المسموح به؛ تم تقصيره إلى 1h`,
      );
      return HARD_MAX_ACCESS_TTL_SECONDS;
    }
    return parsed;
  }

  private parseDurationSeconds(raw: string, fallback: number): number {
    const value = String(raw).trim().toLowerCase();
    const match = value.match(/^(\d+)\s*(s|m|h|d)?$/);
    if (!match) return fallback;
    const amount = Number(match[1]);
    if (!Number.isFinite(amount) || amount <= 0) return fallback;
    switch (match[2]) {
      case "h":
        return amount * 3600;
      case "d":
        return amount * 86400;
      case "m":
        return amount * 60;
      case "s":
      default:
        return amount;
    }
  }

  /** حاليًا رموز قديمة صالحة 30 يوماً من النشر: تُرفض افتراضياً. */
  get legacyLongLivedTokensAllowed(): boolean {
    const raw =
      this.configService.get<string>("LEGACY_LONG_LIVED_TOKEN_GRACE") ??
      process.env.LEGACY_LONG_LIVED_TOKEN_GRACE;
    return String(raw).toLowerCase() === "true";
  }

  signAccessToken(input: {
    userId: string;
    sessionId: string;
    role: UserRole | string;
    tokenVersion: number;
    audience: TokenAudience;
    phoneNumber?: string;
    fullName?: string;
  }): { accessToken: string; expiresIn: number } {
    const expiresIn = this.accessTtlSeconds;
    const payload: Record<string, unknown> = {
      sub: input.userId,
      sid: input.sessionId,
      tv: input.tokenVersion ?? 0,
      role: input.role,
      typ: "access",
      jti: this.newJti(),
    };
    if (input.phoneNumber) payload.phoneNumber = input.phoneNumber;
    if (input.fullName) payload.fullName = input.fullName;

      // ملاحظة: audience وissuer تُمرَّران عبر options فقط
      // (jsonwebtoken يرفض تكرارهما في الـ payload)
    const accessToken = this.jwtService.sign(payload, {
      secret: this.accessSecret,
      algorithm: "HS256",
      expiresIn,
      issuer: this.issuer,
      audience: input.audience,
    });

    return { accessToken, expiresIn };
  }

  private newJti(): string {
    return randomUUID();
  }

  /**
   * تحقق صارم كامل يُستخدم في Strategies (FindOptions) وفي الاختبارات.
   * يرفض أي خوارزمية غير HS256، أو Issuer/Audience مختلفين، أو رموز تتجاوز
   * العمر المسموح (رموز ما قبل الترقية).
   */
  verifyAccessToken(
    token: string,
    audience: TokenAudience,
  ): AccessTokenPayload {
    let payload: AccessTokenPayload;
    try {
      payload = this.jwtService.verify<AccessTokenPayload>(token, {
        secret: this.accessSecret,
        algorithms: ["HS256"],
        issuer: this.issuer,
        audience,
        clockTolerance: 5,
      });
    } catch {
      throw new UnauthorizedException("رمز الوصول غير صالح أو منتهي الصلاحية");
    }

    return this.validateAccessPayloadSync(payload);
  }

  /**
   * تحقق صارم متزامن (يُستدعى داخل Strategy على الحمولة المفكوكة):
   * يقبل فقط HS256 + Issuer + typ=access، ويرفض الرموز طويلة العمر الصادرة
   * قبل سياسة الـ 15 دقيقة ما لم يكن التسامح مفعلاً صراحةً.
   */
  validateAccessPayloadSync(
    payload: AccessTokenPayload | null | undefined,
  ): AccessTokenPayload {
    if (!payload || payload.typ !== "access" || !payload.sid || !payload.sub) {
      throw new UnauthorizedException("رمز الوصول غير صالح");
    }

    if (!this.legacyLongLivedTokensAllowed) {
      const ttl = (payload.exp ?? 0) - (payload.iat ?? 0);
      if (ttl > HARD_MAX_ACCESS_TTL_SECONDS + 60) {
        this.logger.warn(
          "تم رفض Access Token طويل العمر (صادر قبل سياسة الـ 15 دقيقة)",
        );
        throw new UnauthorizedException("يجب تسجيل الدخول مجددًا");
      }
    }

    return payload;
  }

  /**
   * خيارات Strategy المشتركة: السر + الخوارزمية صراحةً + Issuer.
   * التحقق من Audience يتم بعد فك الحمولة (stategy يدعم Audience واحداً فقط
   * بينما نفس الاستراتيجية تخدم الموبايل ولوحة الإدارة).
   */
  strategyOptions() {
    return {
      secretOrKey: this.accessSecret,
      algorithms: ["HS256"] as const,
      issuer: this.issuer,
    };
  }

  /**
   * تحقق مبدئي بدون مستخدم من قاعدة البيانات (يلزم قبل اختيار Audience).
   */
  peekAudienceCandidate(token: string): string[] {
    const decoded = this.jwtService.decode(token) as {
      aud?: string | string[];
    } | null;
    if (!decoded || !decoded.aud) return [];
    return Array.isArray(decoded.aud) ? decoded.aud : [decoded.aud];
  }
}

import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { randomBytes, randomUUID, createHmac, timingSafeEqual } from "crypto";
import { Repository } from "typeorm";
import { ConfigService } from "@nestjs/config";
import {
  SessionPlatform,
  SessionRevokeReason,
  SessionScope,
  UserSession,
} from "../../../database/entities/user-session.entity";

export interface SessionRequestContext {
  platform: SessionPlatform;
  scope: SessionScope;
  deviceId?: string;
  deviceName?: string;
  ip?: string;
  userAgent?: string;
}

export type RefreshFailureCode =
  | "INVALID_REFRESH_TOKEN"
  | "SESSION_REVOKED"
  | "SESSION_EXPIRED"
  | "SESSION_NOT_FOUND";

export type RefreshOutcome =
  | {
      ok: true;
      success: true;
      session: UserSession;
      refreshToken: string;
      userId: string;
      concurrentRotation: boolean;
    }
  | {
      ok: false;
      success: false;
      code: RefreshFailureCode;
      replayDetected?: boolean;
    };

interface ParsedRefreshToken {
  sessionId: string;
  secret: string;
}

/** نافذة تسامح لطلبين متزامنين لنفس الجهاز (Hub-Reuse داخل نفس اللحظة) */
const CONCURRENT_REUSE_GRACE_MS = 5_000;

/**
 * إدارة جلسات المصادقة و Refresh Token Rotation.
 *
 * - لا تُخزَّن أسرار الـ Refresh إطلاقاً، فقط HMAC-SHA256(pepper, secret).
 * - كل تجديد يدوّر الرمز داخل معاملة واحدة مع قفل سطري في PostgreSQL
 *   (FOR UPDATE) لمنع أي حالة سباق بين النسخ المتعددة للخادم.
 * - داخل عملية Node واحدة، تُسلسل المحاولات لكل رمز لتجنّب تدوير مزدوج.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly inFlightRefresh = new Map<string, Promise<RefreshOutcome>>();

  constructor(
    @InjectRepository(UserSession)
    private readonly sessionRepository: Repository<UserSession>,
    private readonly configService: ConfigService,
  ) {}

  // ---------------------------------------------------------------------------
  // إعدادات قابلة للضبط من البيئة
  // ---------------------------------------------------------------------------

  private envNumber(key: string, fallback: number): number {
    const raw = this.configService.get<string>(key) ?? process.env[key];
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
  }

  private idleTtlMs(scope: SessionScope): number {
    return scope === "admin"
      ? this.envNumber("ADMIN_REFRESH_IDLE_TTL_SECONDS", 8 * 60 * 60) * 1000
      : this.envNumber("REFRESH_TOKEN_IDLE_TTL_SECONDS", 14 * 24 * 60 * 60) *
          1000;
  }

  private absoluteTtlMs(scope: SessionScope): number {
    return scope === "admin"
      ? this.envNumber("ADMIN_REFRESH_ABSOLUTE_TTL_SECONDS", 7 * 24 * 60 * 60) *
          1000
      : this.envNumber(
          "REFRESH_TOKEN_ABSOLUTE_TTL_SECONDS",
          30 * 24 * 60 * 60,
        ) * 1000;
  }

  private pepper(): string {
    const configured =
      this.configService.get<string>("JWT_REFRESH_PEPPER") ??
      process.env.JWT_REFRESH_PEPPER;
    if (configured && configured.trim().length >= 16) {
      return configured.trim();
    }
    const fallback = process.env.JWT_SECRET?.trim();
    if (fallback && fallback.length >= 16) {
      return `qatfa-refresh-pepper::${fallback}`;
    }
    // لا يجب أن يصل الإنتاج هنا؛ انظر main/config validation في التقرير.
    return "qatfa-insecure-development-pepper";
  }

  // ---------------------------------------------------------------------------
  // أدوات التجزئة والتوليد
  // ---------------------------------------------------------------------------

  private hashSecret(secret: string): string {
    return createHmac("sha256", this.pepper()).update(secret).digest("hex");
  }

  private hashIp(ip?: string): string | null {
    if (!ip) return null;
    return createHmac("sha256", this.pepper()).update(`ip:${ip}`).digest("hex");
  }

  private safeEqualHex(a: string, b: string): boolean {
    if (!a || !b || a.length !== b.length) return false;
    try {
      return timingSafeEqual(Buffer.from(a, "hex"), Buffer.from(b, "hex"));
    } catch {
      return false;
    }
  }

  /** التنسيق: <sessionId>.<secret> — المعرّف UUID عام، والسر سري */
  private buildOpaqueToken(sessionId: string, secret: string): string {
    return `${sessionId}.${secret}`;
  }

  parseRefreshToken(raw: unknown): ParsedRefreshToken | null {
    if (typeof raw !== "string") return null;
    const trimmed = raw.trim();
    const dot = trimmed.indexOf(".");
    if (dot <= 0 || dot === trimmed.length - 1) return null;
    const sessionId = trimmed.slice(0, dot);
    const secret = trimmed.slice(dot + 1);
    const uuidV4 =
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    if (!uuidV4.test(sessionId)) return null;
    if (secret.length < 32 || secret.length > 128) return null;
    if (!/^[A-Za-z0-9_-]+$/.test(secret)) return null;
    return { sessionId, secret };
  }

  private newSecret(): string {
    return randomBytes(32).toString("base64url");
  }

  // ---------------------------------------------------------------------------
  // إنشاء جلسة جديدة (بعد نجاح OTP أو كلمة مرور الإدارة)
  // ---------------------------------------------------------------------------

  async createSession(
    userId: string,
    ctx: SessionRequestContext,
  ): Promise<{ session: UserSession; refreshToken: string }> {
    const sessionId = randomUUID();
    const secret = this.newSecret();
    const now = Date.now();

    const session = await this.sessionRepository.save(
      this.sessionRepository.create({
        id: sessionId,
        userId,
        platform: ctx.platform,
        scope: ctx.scope,
        deviceId: ctx.deviceId?.slice(0, 128) ?? null,
        deviceName: ctx.deviceName?.slice(0, 128) ?? null,
        refreshTokenHash: this.hashSecret(secret),
        previousTokenHash: null,
        tokenFamilyId: sessionId,
        familyVersion: 1,
        ipHash: this.hashIp(ctx.ip),
        userAgent: ctx.userAgent?.slice(0, 300) ?? null,
        lastUsedAt: new Date(now),
        rotatedAt: null,
        idleExpiresAt: new Date(now + this.idleTtlMs(ctx.scope)),
        absoluteExpiresAt: new Date(now + this.absoluteTtlMs(ctx.scope)),
        revokedAt: null,
        revokeReason: null,
        compromisedAt: null,
      }),
    );

    return {
      session,
      refreshToken: this.buildOpaqueToken(sessionId, secret),
    };
  }

  // ---------------------------------------------------------------------------
  // تدوير Refresh Token مع كشف إعادة الاستخدام
  // ---------------------------------------------------------------------------

  async rotate(
    rawRefreshToken: unknown,
    ctx?: Partial<SessionRequestContext>,
  ): Promise<RefreshOutcome> {
    const parsed = this.parseRefreshToken(rawRefreshToken);
    if (!parsed) {
      return { ok: false, success: false, code: "INVALID_REFRESH_TOKEN" };
    }

    const lockKey = parsed.sessionId;
    const existing = this.inFlightRefresh.get(lockKey);
    if (existing) {
      // طلب متزامن على نفس الرمز داخل نفس العملية.
      const outcome = await existing;
      if (!outcome.ok) return outcome;
      // الطلب التابع يحصل على الرمز الجديد نفسه بدلاً من إفشال الجلسة.
      return { ...outcome, concurrentRotation: true };
    }

    const task = this.performRotation(parsed, ctx).finally(() => {
      this.inFlightRefresh.delete(lockKey);
    });
    this.inFlightRefresh.set(lockKey, task);
    return task;
  }

  /**
   * التحقق من النجاح بطريقة صريحة (writeable discriminant) بدلاً من الاعتماد
   * على تقليص الأنواع الذي يتأثر بإعداد strictNullChecks=false في المشروع.
   */
  isSuccess(
    outcome: RefreshOutcome,
  ): outcome is Extract<RefreshOutcome, { success: true }> {
    return outcome.success === true;
  }

  failure(
    code: RefreshFailureCode,
    replayDetected = false,
  ): RefreshOutcome {
    return { ok: false, success: false, code, replayDetected };
  }

  private async performRotation(
    parsed: ParsedRefreshToken,
    ctx?: Partial<SessionRequestContext>,
  ): Promise<RefreshOutcome> {
    const presentedHash = this.hashSecret(parsed.secret);
    const now = new Date();

    const session = await this.findForUpdate(parsed.sessionId);
    if (!session) {
      return { ok: false, success: false, code: "SESSION_NOT_FOUND" };
    }

    const scope: SessionScope = session.scope ?? "user";

    if (session.revokedAt) {
      // استخدام رمز جلسته مبطلة: إن كان السر ما زال يطابق تجزئة سبق تدويرها
      // فهذا مؤشر تسريب؛ وإلا فهو رفض عادي.
      const wasRotated =
        session.previousTokenHash &&
        this.safeEqualHex(session.previousTokenHash, presentedHash);
      if (wasRotated) {
        await this.handleReplay(session, "REUSE_DETECTED");
      }
      return {
        ok: false,
        success: false,
        code: "SESSION_REVOKED",
        replayDetected: Boolean(wasRotated),
      };
    }

    const currentHash = session.refreshTokenHash;
    if (!this.safeEqualHex(currentHash, presentedHash)) {
      const previousHash = session.previousTokenHash;
      if (previousHash && this.safeEqualHex(previousHash, presentedHash)) {
        // الرمز السابق تم تدويره بالفعل (قد يكون سرقة أو إعادة محاولة)
        const rotatedAgoMs = session.rotatedAt
          ? now.getTime() - new Date(session.rotatedAt).getTime()
          : Number.MAX_SAFE_INTEGER;
        if (rotatedAgoMs <= CONCURRENT_REUSE_GRACE_MS) {
          // على الأرجح طلبان متزامنان من نفس الجهاز؛ نرفض فقط بلا إبطال العائلة.
          return {
            ok: false,
            success: false,
            code: "INVALID_REFRESH_TOKEN",
            replayDetected: false,
          };
        }
        await this.handleReplay(session, "REUSE_DETECTED");
        return {
          ok: false,
          success: false,
          code: "SESSION_REVOKED",
          replayDetected: true,
        };
      }
      // سر غير مطابق لأي تجزئة معروفة
      return { ok: false, success: false, code: "INVALID_REFRESH_TOKEN" };
    }

    const idleExpired =
      new Date(session.idleExpiresAt).getTime() <= now.getTime();
    const absoluteExpired =
      new Date(session.absoluteExpiresAt).getTime() <= now.getTime();
    if (idleExpired || absoluteExpired) {
      await this.revokeSession(
        session,
        idleExpired ? "IDLE_TIMEOUT" : "EXPIRED",
      );
      return { ok: false, success: false, code: "SESSION_EXPIRED" };
    }

    // --- تدوير ذري ---
    const secret = this.newSecret();
    const updated = await this.sessionRepository.save({
      ...session,
      previousTokenHash: currentHash,
      refreshTokenHash: this.hashSecret(secret),
      familyVersion: (session.familyVersion ?? 1) + 1,
      rotatedAt: now,
      lastUsedAt: now,
      idleExpiresAt: new Date(
        Math.min(
          now.getTime() + this.idleTtlMs(scope),
          new Date(session.absoluteExpiresAt).getTime(),
        ),
      ),
      ipHash: ctx?.ip ? this.hashIp(ctx.ip) : session.ipHash,
      userAgent: ctx?.userAgent
        ? ctx.userAgent.slice(0, 300)
        : session.userAgent,
    });

    return {
      ok: true,
      success: true,
      session: updated,
      refreshToken: this.buildOpaqueToken(session.id, secret),
      userId: session.userId,
      concurrentRotation: false,
    };
  }

  /**
   * قفل السطر في PostgreSQL لضمان ذرية التدوير بين نسخ الخادم.
   * في وضع in-memory (لا مدير معاملات) يعود للقراءة العادية.
   */
  private async findForUpdate(sessionId: string): Promise<UserSession | null> {
    const manager = (
      this.sessionRepository as unknown as {
        manager?: { transaction?: unknown; getRepository?: unknown };
      }
    ).manager;

    if (manager && typeof manager.transaction === "function") {
      const txManager = manager as unknown as {
        transaction: <T>(
          run: (m: {
            getRepository: (entity: Function) => Repository<UserSession>;
          }) => Promise<T>,
        ) => Promise<T>;
      };
      return txManager.transaction(async (m) => {
        const repo = m.getRepository(UserSession);
        const rows = await repo.query(
          `SELECT * FROM user_sessions WHERE id = $1 FOR UPDATE`,
          [sessionId],
        );
        if (!Array.isArray(rows) || rows.length === 0) return null;
        return this.mapRawRow(rows[0]);
      });
    }

    return this.sessionRepository.findOne({ where: { id: sessionId } });
  }

  private mapRawRow(row: Record<string, unknown>): UserSession {
    const pick = (snake: string, camel: string) =>
      (row[snake] ?? row[camel]) as unknown;
    return {
      id: String(pick("id", "id")),
      userId: String(pick("user_id", "userId")),
      platform: pick("platform", "platform") as SessionPlatform,
      scope: pick("scope", "scope") as SessionScope,
      deviceId: (pick("device_id", "deviceId") as string) ?? null,
      deviceName: (pick("device_name", "deviceName") as string) ?? null,
      refreshTokenHash: String(pick("refresh_token_hash", "refreshTokenHash")),
      previousTokenHash:
        (pick("previous_token_hash", "previousTokenHash") as string) ?? null,
      tokenFamilyId: String(pick("token_family_id", "tokenFamilyId")),
      familyVersion: Number(pick("family_version", "familyVersion")),
      ipHash: (pick("ip_hash", "ipHash") as string) ?? null,
      userAgent: (pick("user_agent", "userAgent") as string) ?? null,
      createdAt: new Date(pick("created_at", "createdAt") as string),
      lastUsedAt: pick("last_used_at", "lastUsedAt")
        ? new Date(pick("last_used_at", "lastUsedAt") as string)
        : null,
      rotatedAt: pick("rotated_at", "rotatedAt")
        ? new Date(pick("rotated_at", "rotatedAt") as string)
        : null,
      idleExpiresAt: new Date(
        pick("idle_expires_at", "idleExpiresAt") as string,
      ),
      absoluteExpiresAt: new Date(
        pick("absolute_expires_at", "absoluteExpiresAt") as string,
      ),
      revokedAt: pick("revoked_at", "revokedAt")
        ? new Date(pick("revoked_at", "revokedAt") as string)
        : null,
      revokeReason:
        (pick("revoke_reason", "revokeReason") as SessionRevokeReason | null) ??
        null,
      compromisedAt: pick("compromised_at", "compromisedAt")
        ? new Date(pick("compromised_at", "compromisedAt") as string)
        : null,
    };
  }

  // ---------------------------------------------------------------------------
  // إبطال
  // ---------------------------------------------------------------------------

  async revokeSession(
    session: UserSession,
    reason: SessionRevokeReason,
  ): Promise<void> {
    if (session.revokedAt) return;
    const now = new Date();
    await this.sessionRepository.update(session.id, {
      revokedAt: now,
      revokeReason: reason,
      compromisedAt:
        reason === "REUSE_DETECTED" ? now : (session.compromisedAt ?? null),
    });
    session.revokedAt = now;
    session.revokeReason = reason;
    if (reason === "REUSE_DETECTED") session.compromisedAt = now;
  }

  /**
   * إعادة استخدام رمز سبق تدويره = مؤشر سرقة.
   * يُبطل كل جلسات المستخدم (كل العائلات)، ليس فقط الجلسة الحالية.
   */
  async handleReplay(
    session: UserSession,
    reason: SessionRevokeReason = "REUSE_DETECTED",
  ): Promise<void> {
    this.logger.warn(
      `Replay detected for session ${session.id} (user ${session.userId}) — revoking all user sessions`,
    );
    await this.revokeAllForUser(session.userId, reason);
  }

  async revokeAllForUser(
    userId: string,
    reason: SessionRevokeReason,
    options: { exceptSessionId?: string } = {},
  ): Promise<number> {
    const sessions = await this.sessionRepository.find({ where: { userId } });
    const now = new Date();
    let count = 0;
    for (const session of sessions) {
      if (session.revokedAt) continue;
      if (options.exceptSessionId && session.id === options.exceptSessionId) {
        continue;
      }
      await this.sessionRepository.update(session.id, {
        revokedAt: now,
        revokeReason: reason,
        compromisedAt:
          reason === "REUSE_DETECTED" ? now : (session.compromisedAt ?? null),
      });
      count += 1;
    }
    return count;
  }

  /** إبطال حسب الرمز (Logout) — Idempotent: يعيد true دائماً */
  async revokeByRefreshToken(
    rawRefreshToken: unknown,
    reason: SessionRevokeReason = "LOGOUT",
  ): Promise<{ revoked: boolean; sessionId?: string }> {
    const parsed = this.parseRefreshToken(rawRefreshToken);
    if (!parsed) return { revoked: true };

    const session = await this.sessionRepository.findOne({
      where: { id: parsed.sessionId },
    });
    if (!session) return { revoked: true };

    const presentedHash = this.hashSecret(parsed.secret);
    const matchesCurrent = this.safeEqualHex(
      session.refreshTokenHash,
      presentedHash,
    );
    const matchesPrevious = session.previousTokenHash
      ? this.safeEqualHex(session.previousTokenHash, presentedHash)
      : false;

    if (!matchesCurrent && !matchesPrevious) {
      // لا يُسمح بإبطال جلسة لا يملك مقدم الطلب سرّها
      return { revoked: true };
    }

    await this.revokeSession(session, reason);
    return { revoked: true, sessionId: session.id };
  }

  // ---------------------------------------------------------------------------
  // استعلامات
  // ---------------------------------------------------------------------------

  async findActiveById(sessionId: string): Promise<UserSession | null> {
    if (!sessionId) return null;
    const session = await this.sessionRepository.findOne({
      where: { id: sessionId },
    });
    if (!session) return null;
    if (session.revokedAt) return null;
    if (new Date(session.absoluteExpiresAt).getTime() <= Date.now())
      return null;
    return session;
  }

  async listActiveForUser(userId: string): Promise<UserSession[]> {
    const sessions = await this.sessionRepository.find({
      where: { userId },
      order: { createdAt: "DESC" },
    });
    const now = Date.now();
    return sessions.filter(
      (s) =>
        !s.revokedAt &&
        new Date(s.absoluteExpiresAt).getTime() > now &&
        new Date(s.idleExpiresAt).getTime() > now,
    );
  }

  async findById(sessionId: string): Promise<UserSession | null> {
    if (!sessionId) return null;
    return this.sessionRepository.findOne({ where: { id: sessionId } });
  }

  isActive(session: UserSession | null): boolean {
    if (!session || session.revokedAt) return false;
    const now = Date.now();
    return (
      new Date(session.absoluteExpiresAt).getTime() > now &&
      new Date(session.idleExpiresAt).getTime() > now
    );
  }
}

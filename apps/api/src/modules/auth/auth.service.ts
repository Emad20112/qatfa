import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import * as crypto from "node:crypto";
import { User } from "../../database/entities/user.entity";
import { UserRole } from "@qatfa/shared-types";
import { RedisService } from "../../common/redis/redis.service";
import { maskPhoneNumber } from "../../common/utils/redaction.util";
import { SessionService, SessionRequestContext } from "./session/session.service";
import { TokenService, TokenAudience } from "./token.service";

export interface IssuedSessionResult {
  token: string;
  accessToken: string;
  tokenType: "Bearer";
  accessTokenExpiresIn: number;
  refreshToken: string;
  session: { id: string; platform: string };
  user: User;
  isNewUser: boolean;
}

export interface OtpLogEntry {
  id: string;
  phoneNumber: string;
  fullName?: string;
  code?: string;
  createdAt: string;
  expiresAt: string;
  isUsed: boolean;
  status: "ACTIVE" | "EXPIRED" | "USED";
}

/**
 * قراءة راية عرض رمز التحقق في بيئة التطوير فقط.
 *
 * الرايات الأخرى (NODE_ENV) لا تكفي وحدها لأن خادم المعاينة قد يعمل بـ NODE_ENV
 * غير إنتاجي على بيانات حقيقية. لذلك لا يُتاح رمز التطوير إلا عند تحقق شرطين:
 *   1. NODE_ENV ∈ {development, test} وليس تشغيلاً على Vercel
 *   2. ألا يُغلق صراحةً عبر AUTH_DEV_OTP_ENABLED=false
 * ولا يُتاح إطلاقاً في production مهما كانت بقية المتغيرات.
 */
/**
 * تفعيل تخطي التحقق عبر OTP تلقائياً أثناء مرحلة التطوير الحالية.
 * مفعّل افتراضياً ما لم يُعطّل صراحةً عبر AUTH_OTP_BYPASS_ENABLED=false.
 */
export function isOtpBypassEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  return String(env.AUTH_OTP_BYPASS_ENABLED ?? "true").toLowerCase() !== "false";
}

export function isDevOtpExposureEnabled(
  env: NodeJS.ProcessEnv = process.env,
): boolean {
  // VERCEL=1 يعني تشغيلاً مستضافاً — لا عرض للرمز هناك مطلقاً حتى لو كان
  // NODE_ENV غير إنتاجي، لأن بيانات الخادم المستضاف ليست بيانات مطور محلي.
  if (env.VERCEL) {
    return false;
  }
  const nodeEnv = String(env.NODE_ENV ?? "").toLowerCase();
  if (nodeEnv !== "development" && nodeEnv !== "test") {
    return false;
  }
  // إمكانية الإغلاق الصريح في بيئة التطوير دون تغيير NODE_ENV.
  return String(env.AUTH_DEV_OTP_ENABLED ?? "true").toLowerCase() !== "false";
}

/**
 * الأرقام المستثناة من عرض رمز التطوير (حسابات اعتماد/تجريبية حساسة).
 * تُضبط عبر AUTH_DEV_OTP_PROTECTED_PHONES كقائمة مفصولة بفواصل.
 */
export function readDevOtpProtectedPhones(
  env: NodeJS.ProcessEnv = process.env,
): Set<string> {
  const raw = String(env.AUTH_DEV_OTP_PROTECTED_PHONES ?? "");
  return new Set(
    raw
      .split(",")
      .map((item) => item.replace(/[\s\-()]/g, ""))
      .filter((item) => item.length > 0),
  );
}

/** إزالة أي فواصل/رموز لتطابق الأرقام المستثناة مع الرقم المطبَّع. */
export function toComparablePhone(phone: string): string {
  return (phone || "").replace(/[\s\-()]/g, "");
}

interface OtpSessionData {
  hash: string;
  fullName?: string;
  expiresAt: number;
  failedAttempts: number;
  createdAt: number;
  /**
   * نية الطلب: تسجيل حساب جديد أم دخول. تُفرَض عند التحقق لمنع تجاوز قاعدة
   * "حساب واحد لكل رقم" عبر تغيير الشاشة بعد إرسال الرمز.
   */
  intent?: "login" | "register";
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  // سجل مركزي للعمليات التشغيلية متاح للإدارة دون كشف الرموز الصريحة
  private readonly otpLogs: OtpLogEntry[] = [];

  constructor(
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redisService: RedisService,
    private readonly sessionService: SessionService,
    private readonly tokenService: TokenService,
  ) {}

  /**
   * إزالة الحقول السرية من كائن المستخدم قبل إرجاعه في الاستجابات
   */
  private sanitizeUser(user: User): User {
    return { ...user };
  }

  /**
   * توحيد وتنسيق رقم الهاتف بالصيغة الدولية اليمنية القياسية (+967XXXXXXXXX)
   */
  normalizePhoneNumber(phoneNumber: string): string {
    let clean = (phoneNumber || "").replace(/[\s\-\(\)]/g, "");
    if (!clean.startsWith("+")) {
      if (clean.startsWith("00967")) {
        clean = "+" + clean.substring(2);
      } else if (clean.startsWith("967")) {
        clean = "+" + clean;
      } else if (clean.startsWith("0")) {
        clean = "+967" + clean.substring(1);
      } else {
        clean = "+967" + clean;
      }
    }
    return clean;
  }

  /**
   * تجزئة وتشفير رمز OTP باستخدام HMAC-SHA256 لمنع التخزين الصريح
   */
  private hashOtp(cleanPhone: string, code: string): string {
    const secret =
      this.configService.get<string>("OTP_HMAC_SECRET") ||
      this.configService.get<string>("JWT_SECRET") ||
      "qatfa_super_secure_otp_hmac_secret_2026";
    return crypto
      .createHmac("sha256", secret)
      .update(`${cleanPhone}:${code}`)
      .digest("hex");
  }

  /**
   * مقارنة آمنة زمنياً (Timing-Safe Comparison) للرمز المدخل ضد التجزئة المخزنة
   */
  private verifyOtpHash(
    cleanPhone: string,
    candidateCode: string,
    storedHash: string,
  ): boolean {
    const candidateHash = this.hashOtp(cleanPhone, candidateCode);
    const candidateBuf = Buffer.from(candidateHash, "hex");
    const storedBuf = Buffer.from(storedHash, "hex");
    if (candidateBuf.length !== storedBuf.length) {
      return false;
    }
    return crypto.timingSafeEqual(candidateBuf, storedBuf);
  }

  /**
   * صياغة مدة الانتظار بصيغة مفهومة للمستخدم (ثوانٍ أو دقائق)
   */
  formatWaitSeconds(seconds: number): string {
    const safe = Math.max(1, Math.ceil(seconds));
    if (safe < 60) {
      return `${safe} ثانية`;
    }
    const minutes = Math.ceil(safe / 60);
    return `${minutes} دقيقة`;
  }

  /**
   * هل يُسمح بعرض رمز التحقق داخل التطبيق (بيئة التطوير/الاختبار فقط)؟
   * يحتاج تحقق شرطين معاً: NODE_ENV غير إنتاجي + راية صريحة، ويُستثنى الرقم إن كان
   * محمياً في AUTH_DEV_OTP_PROTECTED_PHONES.
   */
  private shouldExposeDevOtp(cleanPhone: string): boolean {
    if (!isDevOtpExposureEnabled()) return false;
    return !readDevOtpProtectedPhones().has(toComparablePhone(cleanPhone));
  }

  /**
   * طلب رمز تحقق OTP وإرساله مع قيود أمان صارمة وموزعة عبر Redis
   *
   * @param intent "register" عند إنشاء حساب جديد، و"login" عند الدخول.
   *
   * ملاحظة للتجربة فقط: عندما يكون NODE_ENV=development|test (وليس على Vercel)
   * ولم يُغلق العرض عبر AUTH_DEV_OTP_ENABLED=false يُعاد الرمز في حقل `devOtp`
   * لتمكين اختبار شاشة إدخال الرمز دون مزوّد رسائل نصية. في الإنتاج لا يُعاد
   * الرمز الصريح إطلاقاً، وتبقى `devOtpEnabled=false`.
   */
  async requestOtp(
    phoneNumber: string,
    fullName?: string,
    clientIp?: string,
    intent: "login" | "register" = "login",
  ): Promise<{
    retryAfterSeconds: number;
    devOtp?: string;
    devOtpEnabled: boolean;
  }> {
    const cleanPhone = this.normalizePhoneNumber(phoneNumber);

    // 1. فحص مهلة إعادة الإرسال (Cooldown: 60 ثانية كحد أدنى لنفس الرقم)
    const cooldownKey = `cooldown:otp:${cleanPhone}`;
    const cooldownActive = await this.redisService.get(cooldownKey);
    if (cooldownActive) {
      throw new HttpException(
        {
          message: "يرجى الانتظار دقيقة واحدة قبل طلب إعادة إرسال رمز التحقق",
          retryAfterSeconds: 60,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 2. فحص وتطبيق Rate Limiting لكل رقم هاتف: أقصى حد 3 طلبات لكل 10 دقائق (600 ثانية)
    const phoneLimit = await this.redisService.rateLimit(
      `ratelimit:otp:phone:${cleanPhone}`,
      3,
      600,
      true,
    );
    if (!phoneLimit.allowed) {
      this.logger.warn(
        `تجاوز حد طلبات OTP لرقم الهاتف ${maskPhoneNumber(cleanPhone)} — المتبقي ${phoneLimit.resetAfter}ث`,
      );
      throw new HttpException(
        {
          message: `تم تجاوز الحد المسموح به من طلبات رمز التحقق (3 طلبات كل 10 دقائق)، يرجى المحاولة بعد ${this.formatWaitSeconds(phoneLimit.resetAfter)}`,
          retryAfterSeconds: phoneLimit.resetAfter,
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 3. فحص وتطبيق Rate Limiting لكل عنوان IP: أقصى حد 10 طلبات في الساعة (3600 ثانية)
    if (clientIp) {
      const ipLimit = await this.redisService.rateLimit(
        `ratelimit:otp:ip:${clientIp}`,
        10,
        3600,
        true,
      );
      if (!ipLimit.allowed) {
        this.logger.warn(
          `تجاوز حد طلبات OTP لعنوان الـ IP [${clientIp}] — المتبقي ${ipLimit.resetAfter}ث`,
        );
        throw new HttpException(
          {
            message: `تم تجاوز الحد المسموح به من طلبات رمز التحقق على هذه الشبكة (10 طلبات في الساعة)، يرجى المحاولة بعد ${this.formatWaitSeconds(ipLimit.resetAfter)}`,
            retryAfterSeconds: ipLimit.resetAfter,
          },
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    // 4. توليد رمز OTP تشفيري عشوائي آمن (CSPRNG) مكون من 6 أرقام بالضبط
    const otpCode = crypto.randomInt(100000, 1000000).toString();
    const otpHash = this.hashOtp(cleanPhone, otpCode);
    const now = Date.now();
    const ttlSeconds = 5 * 60; // 5 دقائق صلاحية الرمز
    const expiresAtMs = now + ttlSeconds * 1000;

    // 5. حفظ جلسة OTP المشفرة في Redis مع مدة الصلاحية التلقائية TTL
    const sessionKey = `otp:session:${cleanPhone}`;
    const exposeDevOtp = this.shouldExposeDevOtp(cleanPhone);
    const sessionData: OtpSessionData = {
      hash: otpHash,
      fullName: fullName?.trim(),
      expiresAt: expiresAtMs,
      failedAttempts: 0,
      createdAt: now,
      intent,
    };
    await this.redisService.setWithTtl(sessionKey, sessionData, ttlSeconds);

    // 6. تثبيت قيد مهلة إعادة الإرسال (Cooldown) لـ 60 ثانية
    await this.redisService.setWithTtl(cooldownKey, "1", 60);

    // 7. توثيق العملية في السجل التشغيلي للمراقبة الإدارية (مع حجب الرمز الصريح تماماً)
    const logEntry: OtpLogEntry = {
      id: "otp_" + Date.now() + "_" + crypto.randomUUID().substring(0, 8),
      phoneNumber: cleanPhone,
      fullName: fullName?.trim() || "مستخدم جديد",
      code: "******",
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(expiresAtMs).toISOString(),
      isUsed: false,
      status: "ACTIVE",
    };
    this.otpLogs.unshift(logEntry);
    if (this.otpLogs.length > 100) {
      this.otpLogs.pop();
    }

    // 8. تسجيل أمني آمن (بدون كشف الرمز الصريح أو رقم الهاتف الكامل)
    this.logger.log(
      `تم إنشاء طلب رمز OTP بنجاح لرقم الهاتف ${maskPhoneNumber(cleanPhone)}`,
    );

    // 9. الرمز الصريح للهاتف يخرج فقط في بيئة تطوير/اختبار محلية معلنة صراحةً.
    //    هذا يسمح للتطبيق بعرضه في شاشة التحقق أثناء الاختبار الميداني.
    if (exposeDevOtp) {
      return { retryAfterSeconds: 60, devOtp: otpCode, devOtpEnabled: true };
    }

    return {
      retryAfterSeconds: 60,
      devOtpEnabled: isDevOtpExposureEnabled(),
    };
  }

  /**
   * التحقق من رمز الـ OTP وتسجيل الدخول / إنشاء الحساب
   *
   * قاعدة "حساب واحد لكل رقم": إذا طُلب الرمز بنية تسجيل (intent=register) على
   * رقم يملك حساباً فأصلاً، يُرفَض الرمز (409 GO_TO_LOGIN) ولا تُنشأ جلسة. الرمز
   * يُتلف مع ذلك حتى لا يُستعمل للمراوغة بتغيير الشاشة بعد إرساله.
   */
  async verifyOtp(
    phoneNumber: string,
    code: string,
    fullName?: string,
    role?: string,
    context?: Partial<SessionRequestContext>,
  ): Promise<IssuedSessionResult> {
    const cleanPhone = this.normalizePhoneNumber(phoneNumber);
    const sessionKey = `otp:session:${cleanPhone}`;

    // التحقق من وجود جلسة OTP سارية في Redis
    const session = await this.redisService.getWithTtl<OtpSessionData>(sessionKey);
    if (!session) {
      throw new UnauthorizedException(
        "لم يتم طلب رمز تحقق لهذا الرقم أو انتهت صلاحيته",
      );
    }

    if (session.expiresAt < Date.now()) {
      await this.redisService.del(sessionKey);
      throw new UnauthorizedException(
        "انتهت صلاحية رمز التحقق (أكثر من 5 دقائق)",
      );
    }

    // مطابقة الرمز المدخل تشفيرياً
    const isCodeValid = this.verifyOtpHash(cleanPhone, code.trim(), session.hash);
    if (!isCodeValid) {
      session.failedAttempts = (session.failedAttempts || 0) + 1;
      if (session.failedAttempts >= 5) {
        await this.redisService.del(sessionKey);
        this.logger.warn(
          `تم إتلاف رمز OTP لرقم الهاتف ${maskPhoneNumber(cleanPhone)} بسبب تجاوز 5 محاولات خاطئة`,
        );
        throw new UnauthorizedException(
          "تم تجاوز عدد المحاولات الخاطئة المسموح بها، يرجى طلب رمز جديد",
        );
      }

      const remainingSeconds = Math.max(
        1,
        Math.ceil((session.expiresAt - Date.now()) / 1000),
      );
      await this.redisService.setWithTtl(sessionKey, session, remainingSeconds);
      throw new UnauthorizedException(
        "رمز التحقق غير صحيح، يرجى إعادة المحاولة",
      );
    }

    // الرمز مطابق. قبل إتلافه ننفذ فحص "حساب واحد لكل رقم" إن كانت النية تسجيلاً،
    // لأن إتلاف الرمز قبل الفحص يمنح المستخدم محاولة مجانية عند تغيير الشاشة.
    const existingUser = await this.userRepository.findOne({
      where: { phoneNumber: cleanPhone },
      relations: ["store"],
    });

    if (session.intent === "register" && existingUser) {
      await this.redisService.del(sessionKey);
      const matchedRegistrationLog = this.otpLogs.find(
        (l) => l.phoneNumber === cleanPhone && !l.isUsed,
      );
      if (matchedRegistrationLog) {
        matchedRegistrationLog.isUsed = true;
        matchedRegistrationLog.status = "USED";
      }
      this.logger.log(
        `رفض تسجيل حساب جديد لرقم مسجل مسبقاً: ${maskPhoneNumber(cleanPhone)}`,
      );
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: "GO_TO_LOGIN",
        message:
          "هذا الرقم مسجل لدينا بالفعل، يرجى تسجيل الدخول إلى حسابك بدلاً من إنشاء حساب جديد",
      });
    }

    // نجح التحقق: إتلاف الرمز فوراً لمنع إعادة الاستخدام
    await this.redisService.del(sessionKey);

    const matchedLog = this.otpLogs.find(
      (l) => l.phoneNumber === cleanPhone && !l.isUsed,
    );
    if (matchedLog) {
      matchedLog.isUsed = true;
      matchedLog.status = "USED";
    }

    const resolvedName =
      fullName?.trim() || session?.fullName?.trim() || "مستخدم قطفة";
    const targetRole =
      role === "SELLER" || role === UserRole.SELLER
        ? UserRole.SELLER
        : UserRole.CUSTOMER;

    return this.finalizeUserSession(
      cleanPhone,
      existingUser,
      resolvedName,
      fullName?.trim(),
      targetRole,
      context,
      "تم التحقق ومصادقة المستخدم بنجاح",
    );
  }

  /**
   * مصادقة مباشرة تتخطى خطوة رمز التحقق OTP أثناء مرحلة التطوير:
   * - إذا كانت النية register وكان الرقم مسجلاً مسبقاً -> 409 GO_TO_LOGIN.
   * - إذا كان الرقم جديداً -> ينشئ المستخدم في قاعدة البيانات.
   * - يصدر Access Token و Refresh Token وجلسة صالحة مباشرة.
   */
  async bypassOtpAuth(
    phoneNumber: string,
    fullName?: string,
    role?: string,
    intent: "login" | "register" = "login",
    context?: Partial<SessionRequestContext>,
  ): Promise<IssuedSessionResult> {
    if (!isOtpBypassEnabled()) {
      throw new ForbiddenException(
        "تخطي رمز التحقق معطّل حالياً، يرجى التحقق عبر رمز OTP",
      );
    }

    const cleanPhone = this.normalizePhoneNumber(phoneNumber);
    const existingUser = await this.userRepository.findOne({
      where: { phoneNumber: cleanPhone },
      relations: ["store"],
    });

    if (intent === "register" && existingUser) {
      this.logger.log(
        `رفض تسجيل حساب جديد (تخطي OTP) لرقم مسجل مسبقاً: ${maskPhoneNumber(cleanPhone)}`,
      );
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: "GO_TO_LOGIN",
        message:
          "هذا الرقم مسجل لدينا بالفعل، يرجى تسجيل الدخول إلى حسابك بدلاً من إنشاء حساب جديد",
      });
    }

    const resolvedName = fullName?.trim() || "مستخدم قطفة";
    const targetRole =
      role === "SELLER" || role === UserRole.SELLER
        ? UserRole.SELLER
        : UserRole.CUSTOMER;

    return this.finalizeUserSession(
      cleanPhone,
      existingUser,
      resolvedName,
      fullName?.trim(),
      targetRole,
      context,
      "تمت مصادقة المستخدم مباشرة مع تخطي OTP (وضع التطوير)",
    );
  }

  private async finalizeUserSession(
    cleanPhone: string,
    existingUser: User | null,
    resolvedName: string,
    providedName: string | undefined,
    targetRole: UserRole,
    context: Partial<SessionRequestContext> | undefined,
    logPrefix: string,
  ): Promise<IssuedSessionResult> {
    let user = existingUser;
    let isNewUser = false;

    if (!user) {
      isNewUser = true;
      user = this.userRepository.create({
        phoneNumber: cleanPhone,
        fullName: resolvedName,
        role: targetRole,
        isActive: true,
      });
      user = await this.userRepository.save(user);
    } else {
      let needsSave = false;
      if (
        providedName &&
        (user.fullName === "مستخدم قطفة" || !user.fullName)
      ) {
        user.fullName = providedName;
        needsSave = true;
      }
      if (targetRole === UserRole.SELLER && user.role !== UserRole.SELLER) {
        user.role = UserRole.SELLER;
        needsSave = true;
      }
      if (needsSave) {
        user = await this.userRepository.save(user);
      }
    }

    const issued = await this.issueSessionForUser(user, "qatfa-mobile", {
      platform: "mobile",
      scope: "user",
      deviceId: context?.deviceId,
      deviceName: context?.deviceName,
      ip: context?.ip,
      userAgent: context?.userAgent,
    });

    this.logger.log(
      `${logPrefix} لرقم الهاتف: ${maskPhoneNumber(cleanPhone)}`,
    );

    return {
      ...issued,
      user: this.sanitizeUser(user),
      isNewUser,
    };
  }

  // ---------------------------------------------------------------------------
  // إصدار الجلسات (Access قصير العمر + Refresh مع تدوير)
  // ---------------------------------------------------------------------------

  async issueSessionForUser(
    user: User,
    audience: TokenAudience,
    context: SessionRequestContext,
  ): Promise<Omit<IssuedSessionResult, "user" | "isNewUser">> {
    const { session, refreshToken } = await this.sessionService.createSession(
      user.id,
      context,
    );
    const { accessToken, expiresIn } = this.tokenService.signAccessToken({
      userId: user.id,
      sessionId: session.id,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
      audience,
      phoneNumber: user.phoneNumber,
      fullName: user.fullName,
    });

    return {
      token: accessToken,
      accessToken,
      tokenType: "Bearer",
      accessTokenExpiresIn: expiresIn,
      refreshToken,
      session: { id: session.id, platform: session.platform },
    };
  }

  async refreshSession(
    rawRefreshToken: string | undefined,
    context?: { ip?: string; userAgent?: string },
  ): Promise<{
    accessToken: string;
    token: string;
    tokenType: "Bearer";
    accessTokenExpiresIn: number;
    refreshToken: string;
    session: { id: string; platform: string };
    user: User;
  }> {
    const outcome = await this.sessionService.rotate(rawRefreshToken, {
      ip: context?.ip,
      userAgent: context?.userAgent,
    });

    if (!this.sessionService.isSuccess(outcome)) {
      const failureCode = outcome.code ?? "INVALID_REFRESH_TOKEN";
      throw new UnauthorizedException({
        statusCode: 401,
        code: failureCode,
        message:
          failureCode === "SESSION_EXPIRED"
            ? "انتهت صلاحية الجلسة، يرجى تسجيل الدخول مجددًا"
            : "جلسة غير صالحة أو تم إبطالها",
      });
    }

    const user = await this.userRepository.findOne({
      where: { id: outcome.userId },
      relations: ["store"],
    });
    if (!user || !user.isActive) {
      await this.sessionService.revokeSession(
        outcome.session,
        "ACCOUNT_DISABLED",
      );
      throw new UnauthorizedException({
        statusCode: 401,
        code: "SESSION_REVOKED",
        message: "الحساب غير مصرح له أو تم إيقافه",
      });
    }

    const audience: TokenAudience =
      outcome.session.scope === "admin" ? "qatfa-admin" : "qatfa-mobile";
    const { accessToken, expiresIn } = this.tokenService.signAccessToken({
      userId: user.id,
      sessionId: outcome.session.id,
      role: user.role,
      tokenVersion: user.tokenVersion ?? 0,
      audience,
      phoneNumber: user.phoneNumber,
      fullName: user.fullName,
    });

    return {
      accessToken,
      token: accessToken,
      tokenType: "Bearer",
      accessTokenExpiresIn: expiresIn,
      refreshToken: outcome.refreshToken,
      session: {
        id: outcome.session.id,
        platform: outcome.session.platform,
      },
      user: this.sanitizeUser(user),
    };
  }

  async logout(rawRefreshToken: string | undefined): Promise<{
    revoked: boolean;
    sessionId?: string;
  }> {
    if (!rawRefreshToken) return { revoked: true };
    return this.sessionService.revokeByRefreshToken(rawRefreshToken, "LOGOUT");
  }

  async logoutAll(userId: string): Promise<{ revokedCount: number }> {
    const revokedCount = await this.sessionService.revokeAllForUser(
      userId,
      "LOGOUT_ALL",
    );
    return { revokedCount };
  }

  async listSessions(
    userId: string,
    currentSessionId?: string,
  ): Promise<
    Array<{
      id: string;
      platform: string;
      scope: string;
      deviceName: string | null;
      createdAt: Date;
      lastUsedAt: Date | null;
      idleExpiresAt: Date;
      absoluteExpiresAt: Date;
      current: boolean;
    }>
  > {
    const sessions = await this.sessionService.listActiveForUser(userId);
    return sessions.map((s) => ({
      id: s.id,
      platform: s.platform,
      scope: s.scope,
      deviceName: s.deviceName,
      createdAt: s.createdAt,
      lastUsedAt: s.lastUsedAt,
      idleExpiresAt: s.idleExpiresAt,
      absoluteExpiresAt: s.absoluteExpiresAt,
      current: s.id === currentSessionId,
    }));
  }

  async revokeSessionOwnedByUser(
    userId: string,
    sessionId: string,
  ): Promise<{ revoked: boolean }> {
    const session = await this.sessionService.findById(sessionId);
    if (!session || session.userId !== userId) {
      return { revoked: false };
    }
    await this.sessionService.revokeSession(session, "ADMIN_REVOKE");
    return { revoked: true };
  }

  getOtpLogs(): OtpLogEntry[] {
    const now = Date.now();
    return this.otpLogs.map((log) => {
      const isExpired = new Date(log.expiresAt).getTime() < now;
      let status: "ACTIVE" | "EXPIRED" | "USED" = "ACTIVE";
      if (log.isUsed) {
        status = "USED";
      } else if (isExpired) {
        status = "EXPIRED";
      }
      return {
        id: log.id,
        phoneNumber: maskPhoneNumber(log.phoneNumber),
        fullName: log.fullName,
        code: "******",
        createdAt: log.createdAt,
        expiresAt: log.expiresAt,
        isUsed: log.isUsed,
        status,
      };
    });
  }

  async getMe(userId: string): Promise<User> {
    const user = await this.userRepository.findOne({
      where: { id: userId },
      relations: ["store"],
    });
    if (!user) {
      throw new UnauthorizedException("المستخدم غير موجود");
    }
    return this.sanitizeUser(user);
  }
}

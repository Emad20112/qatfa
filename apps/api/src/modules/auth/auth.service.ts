import {
  Injectable,
  UnauthorizedException,
  ConflictException,
  HttpException,
  HttpStatus,
  Logger,
} from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { ConfigService } from "@nestjs/config";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import * as crypto from "node:crypto";
import * as bcrypt from "bcryptjs";
import { User } from "../../database/entities/user.entity";
import { UserRole } from "@qatfa/shared-types";
import { RedisService } from "../../common/redis/redis.service";
import { maskPhoneNumber } from "../../common/utils/redaction.util";
import { SessionService, SessionRequestContext } from "./session/session.service";
import { TokenService, TokenAudience } from "./token.service";
import { LoginDto, RegisterDto } from "./dto/auth.dto";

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

interface OtpSessionData {
  hash: string;
  fullName?: string;
  username?: string;
  expiresAt: number;
  failedAttempts: number;
  createdAt: number;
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
    const safeUser: User = { ...user };
    delete safeUser.passwordHash;
    return safeUser;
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
   * إنشاء حساب جديد بالاسم الكامل واسم المستخدم ورقم الهاتف وكلمة المرور
   */
  async register(
    dto: RegisterDto,
    context?: Partial<SessionRequestContext>,
  ): Promise<IssuedSessionResult> {
    const cleanPhone = this.normalizePhoneNumber(dto.phoneNumber);
    const normalizedUsername = dto.username.trim().toLowerCase();
    const trimmedFullName = dto.fullName.trim();

    if (context?.ip) {
      const ipLimit = await this.redisService.rateLimit(
        `ratelimit:register:ip:${context.ip}`,
        15,
        3600,
        false,
      );
      if (!ipLimit.allowed) {
        throw new HttpException(
          "تم تجاوز الحد المسموح به من محاولات التسجيل، يرجى المحاولة لاحقاً",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const existingByPhone = await this.userRepository.findOne({
      where: { phoneNumber: cleanPhone },
    });
    if (existingByPhone) {
      throw new ConflictException(
        "رقم الهاتف مسجل مسبقاً، يمكنك تسجيل الدخول مباشرة",
      );
    }

    const existingByUsername = await this.userRepository.findOne({
      where: { username: normalizedUsername },
    });
    if (existingByUsername) {
      throw new ConflictException(
        "اسم المستخدم مستخدم بالفعل، يرجى اختيار اسم آخر",
      );
    }

    // قصر التسجيل العام على أدوار العميل أو البائع فقط (منع تصعيد الصلاحيات)
    const targetRole =
      dto.role === "SELLER" || dto.role === UserRole.SELLER
        ? UserRole.SELLER
        : UserRole.CUSTOMER;

    const passwordHash = await bcrypt.hash(dto.password, 12);

    const created = this.userRepository.create({
      phoneNumber: cleanPhone,
      username: normalizedUsername,
      fullName: trimmedFullName,
      passwordHash,
      role: targetRole,
      isActive: true,
    });
    const savedUser = await this.userRepository.save(created);

    const issued = await this.issueSessionForUser(savedUser, "qatfa-mobile", {
      platform: "mobile",
      scope: "user",
      deviceId: context?.deviceId,
      deviceName: context?.deviceName,
      ip: context?.ip,
      userAgent: context?.userAgent,
    });

    this.logger.log(
      `تم إنشاء حساب جديد بنجاح للمستخدم (${normalizedUsername}) - ${maskPhoneNumber(cleanPhone)}`,
    );

    return {
      ...issued,
      user: this.sanitizeUser(savedUser),
      isNewUser: true,
    };
  }

  /**
   * تسجيل الدخول برقم الهاتف وكلمة المرور
   */
  async loginWithPassword(
    dto: LoginDto,
    context?: Partial<SessionRequestContext>,
  ): Promise<IssuedSessionResult> {
    const cleanPhone = this.normalizePhoneNumber(dto.phoneNumber);

    const phoneLimit = await this.redisService.rateLimit(
      `ratelimit:login:phone:${cleanPhone}`,
      10,
      900,
      false,
    );
    if (!phoneLimit.allowed) {
      this.logger.warn(
        `تجاوز حد محاولات تسجيل الدخول لرقم الهاتف ${maskPhoneNumber(cleanPhone)}`,
      );
      throw new HttpException(
        "تم تجاوز عدد محاولات تسجيل الدخول، يرجى الانتظار والمحاولة لاحقاً",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    if (context?.ip) {
      const ipLimit = await this.redisService.rateLimit(
        `ratelimit:login:ip:${context.ip}`,
        30,
        900,
        false,
      );
      if (!ipLimit.allowed) {
        throw new HttpException(
          "تم تجاوز الحد المسموح به من الطلبات، يرجى المحاولة لاحقاً",
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }

    const user = await this.userRepository
      .createQueryBuilder("u")
      .addSelect("u.passwordHash")
      .leftJoinAndSelect("u.store", "store")
      .where("u.phoneNumber = :phoneNumber", { phoneNumber: cleanPhone })
      .getOne();

    if (!user || !user.passwordHash) {
      throw new UnauthorizedException("رقم الهاتف أو كلمة المرور غير صحيحة");
    }

    if (!user.isActive) {
      throw new UnauthorizedException(
        "تم إيقاف هذا الحساب، يرجى التواصل مع الدعم الفني",
      );
    }

    const isPasswordValid = await bcrypt.compare(
      dto.password,
      user.passwordHash,
    );
    if (!isPasswordValid) {
      throw new UnauthorizedException("رقم الهاتف أو كلمة المرور غير صحيحة");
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
      `تم تسجيل الدخول بنجاح لرقم الهاتف ${maskPhoneNumber(cleanPhone)}`,
    );

    return {
      ...issued,
      user: this.sanitizeUser(user),
      isNewUser: false,
    };
  }

  /**
   * طلب رمز تحقق OTP وإرساله مع قيود أمان صارمة وموزعة عبر Redis
   */
  async requestOtp(
    phoneNumber: string,
    fullName?: string,
    clientIp?: string,
    username?: string,
  ): Promise<{ retryAfterSeconds: number }> {
    const cleanPhone = this.normalizePhoneNumber(phoneNumber);

    // 1. فحص مهلة إعادة الإرسال (Cooldown: 60 ثانية كحد أدنى لنفس الرقم)
    const cooldownKey = `cooldown:otp:${cleanPhone}`;
    const cooldownActive = await this.redisService.get(cooldownKey);
    if (cooldownActive) {
      throw new HttpException(
        "يرجى الانتظار دقيقة واحدة قبل طلب إعادة إرسال رمز التحقق",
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
        `تجاوز حد طلبات OTP لرقم الهاتف ${maskPhoneNumber(cleanPhone)}`,
      );
      throw new HttpException(
        "تم تجاوز الحد المسموح به من طلبات رمز التحقق، يرجى المحاولة بعد قليل",
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    // 3. فحص وتطبيق Rate Limiting لكل عنوان IP: أقصى حد 10 طلبات في الساعة (3600 ثانية)
    if (clientIp) {
      const ipLimit = await this.redisService.rateLimit(
        `ratelimit:otp:ip:${clientIp}`,
        10,
        3600,
        false,
      );
      if (!ipLimit.allowed) {
        this.logger.warn(`تجاوز حد طلبات OTP لعنوان الـ IP [${clientIp}]`);
        throw new HttpException(
          "تم تجاوز الحد المسموح به من الطلبات، يرجى المحاولة لاحقاً",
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
    const sessionData: OtpSessionData = {
      hash: otpHash,
      fullName: fullName?.trim(),
      username: username?.trim().toLowerCase(),
      expiresAt: expiresAtMs,
      failedAttempts: 0,
      createdAt: now,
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

    return {
      retryAfterSeconds: 60,
    };
  }

  /**
   * التحقق من رمز الـ OTP وتسجيل الدخول / إنشاء الحساب
   */
  async verifyOtp(
    phoneNumber: string,
    code: string,
    fullName?: string,
    role?: string,
    context?: Partial<SessionRequestContext>,
    username?: string,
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

    // نجح التحقق: إتلاف الرمز فوراً لمنع إعادة الاستخدام
    await this.redisService.del(sessionKey);

    const matchedLog = this.otpLogs.find(
      (l) => l.phoneNumber === cleanPhone && !l.isUsed,
    );
    if (matchedLog) {
      matchedLog.isUsed = true;
      matchedLog.status = "USED";
    }

    let user = await this.userRepository.findOne({
      where: { phoneNumber: cleanPhone },
      relations: ["store"],
    });

    let isNewUser = false;
    const resolvedName =
      fullName?.trim() || session?.fullName?.trim() || "مستخدم قطفة";
    const resolvedUsername =
      username?.trim().toLowerCase() || session?.username || null;
    const targetRole =
      role === "SELLER" || role === UserRole.SELLER
        ? UserRole.SELLER
        : UserRole.CUSTOMER;

    if (!user) {
      isNewUser = true;
      user = this.userRepository.create({
        phoneNumber: cleanPhone,
        username: resolvedUsername,
        fullName: resolvedName,
        role: targetRole,
        isActive: true,
      });
      user = await this.userRepository.save(user);
    } else {
      let needsSave = false;
      if (
        fullName?.trim() &&
        (user.fullName === "مستخدم قطفة" || !user.fullName)
      ) {
        user.fullName = fullName.trim();
        needsSave = true;
      }
      if (resolvedUsername && !user.username) {
        user.username = resolvedUsername;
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
      `تم التحقق ومصادقة المستخدم بنجاح لرقم الهاتف: ${maskPhoneNumber(cleanPhone)}`,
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

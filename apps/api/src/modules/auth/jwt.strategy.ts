import { Injectable, UnauthorizedException } from "@nestjs/common";
import { PassportStrategy } from "@nestjs/passport";
import { ExtractJwt, Strategy } from "passport-jwt";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { FastifyRequest } from "fastify";
import { User } from "../../database/entities/user.entity";
import { SessionService } from "./session/session.service";
import { AccessTokenPayload, TokenService } from "./token.service";

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  constructor(
    private readonly tokenService: TokenService,
    @InjectRepository(User)
    private readonly userRepository: Repository<User>,
    private readonly sessionService: SessionService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      passReqToCallback: true,
      // خوارزمية واحدة صريحة + Issuer إلزاميان — لا قبول الخوارزمية "none"
      // ولا رموز صادرة من أنظمة أخرى تشترك معنا في السر.
      ...tokenService.strategyOptions(),
    } as never);
  }

  async validate(request: FastifyRequest, payload: AccessTokenPayload) {
    // 1. تحقق صارم من نوع الرمز وعمره ووجود الجلسة
    this.tokenService.validateAccessPayloadSync(payload);

    // 2. رفض رموز منصة أخرى (رسالة موحدة لتقليل تسريب المعلومات)
    if (!payload.aud) {
      throw new UnauthorizedException("رمز الوصول غير صالح");
    }

    const session = await this.sessionService.findActiveById(payload.sid);
    if (!session || session.userId !== payload.sub) {
      throw new UnauthorizedException("انتهت الجلسة أو تم إبطالها");
    }

    // 3. ربط الرمز بمنصته: رمز إدارة لا يُقبل كرمز موبايل والعكس صحيح
    const expectedAudience =
      session.scope === "admin" ? "qatfa-admin" : "qatfa-mobile";
    const tokenAudience = Array.isArray(payload.aud) ? payload.aud[0] : payload.aud;
    if (tokenAudience !== expectedAudience) {
      throw new UnauthorizedException("رمز الوصول غير صالح");
    }

    const user = await this.userRepository.findOne({
      where: { id: payload.sub },
      relations: ["store"],
    });
    if (!user || !user.isActive) {
      throw new UnauthorizedException("الحساب غير مصرح له أو تم إيقافه");
    }

    // إبطال فوري لكل الرموز القائمة عند تعطيل الحساب أو تغيير النسخة
    if ((user.tokenVersion ?? 0) !== (payload.tv ?? 0)) {
      throw new UnauthorizedException("تم إبطال جلستك، يرجى تسجيل الدخول مجددًا");
    }

    // يتيح للـ Controller معرفة الجلسة الحالية دون فك الرمز مرة أخرى
    if (request && typeof request === "object") {
      (request as unknown as { authSessionId?: string }).authSessionId =
        session.id;
    }

    return user;
  }
}

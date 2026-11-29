import { Module } from "@nestjs/common";
import { JwtModule } from "@nestjs/jwt";
import { PassportModule } from "@nestjs/passport";
import { ConfigModule, ConfigService } from "@nestjs/config";
import { AuthService } from "./auth.service";
import { AuthController } from "./auth.controller";
import { JwtStrategy } from "./jwt.strategy";
import { TokenService } from "./token.service";
import { SessionModule } from "./session/session.module";
import { User } from "../../database/entities/user.entity";
import { DatabaseModule } from "../../database/database.module";
import { resolveJwtSecret } from "../../common/utils/jwt-secret";

/**
 * ملاحظة: مدة صلاحية الرمز لم تعد تُضبط هنا؛ TokenService يضبطها
 * صراحةً لكل رمز (15 دقيقة افتراضياً عبر ACCESS_TOKEN_TTL).
 */
@Module({
  imports: [
    DatabaseModule.forFeature([User]),
    SessionModule,
    PassportModule.register({ defaultStrategy: "jwt" }),
    JwtModule.registerAsync({
      imports: [ConfigModule],
      useFactory: async (configService: ConfigService) => ({
        secret: resolveJwtSecret(configService),
        signOptions: {
          algorithm: "HS256",
          issuer: configService.get<string>("JWT_ISSUER") ?? "qatfa-api",
        },
      }),
      inject: [ConfigService],
    }),
  ],
  controllers: [AuthController],
  providers: [AuthService, JwtStrategy, TokenService],
  exports: [AuthService, TokenService, SessionModule, PassportModule, JwtModule],
})
export class AuthModule {}

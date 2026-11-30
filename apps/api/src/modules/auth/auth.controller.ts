import {
  Controller,
  Post,
  Get,
  Body,
  HttpCode,
  HttpStatus,
  UseGuards,
  Req,
  Param,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { FastifyRequest } from "fastify";
import { AuthService } from "./auth.service";
import {
  LoginDto,
  RegisterDto,
  RequestOtpDto,
  VerifyOtpDto,
} from "./dto/auth.dto";
import { LogoutSessionDto, RefreshSessionDto } from "./dto/session.dto";
import { Public, Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import { UserRole } from "@qatfa/shared-types";

@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post("register")
  @HttpCode(HttpStatus.CREATED)
  async register(@Body() dto: RegisterDto, @Req() req?: FastifyRequest) {
    const result = await this.authService.register(dto, {
      ip: req?.ip,
      userAgent: req?.headers?.["user-agent"] as string | undefined,
    });
    return {
      message: "تم إنشاء الحساب بنجاح",
      data: result,
    };
  }

  @Public()
  @Post("login")
  @HttpCode(HttpStatus.OK)
  async login(@Body() dto: LoginDto, @Req() req?: FastifyRequest) {
    const result = await this.authService.loginWithPassword(dto, {
      ip: req?.ip,
      userAgent: req?.headers?.["user-agent"] as string | undefined,
    });
    return {
      message: "تم تسجيل الدخول بنجاح",
      data: result,
    };
  }

  @Public()
  @Post("request-otp")
  @HttpCode(HttpStatus.OK)
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req?: FastifyRequest) {
    const clientIp = req?.ip;
    const result = await this.authService.requestOtp(
      dto.phoneNumber,
      dto.fullName,
      clientIp,
      dto.username,
    );
    return {
      message: "تم إرسال رمز التحقق بنجاح",
      data: result,
    };
  }

  // دعم مسار بديل متوافق مع api_endpoints في تطبيقات الجوال
  @Public()
  @Post("otp/request")
  @HttpCode(HttpStatus.OK)
  async requestOtpAlias(@Body() dto: RequestOtpDto, @Req() req?: FastifyRequest) {
    return this.requestOtp(dto, req);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(HttpStatus.OK)
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    const result = await this.authService.verifyOtp(
      dto.phoneNumber,
      dto.code,
      dto.fullName,
      dto.role,
      undefined,
      dto.username,
    );
    return {
      message: "تم التحقق وتسجيل الدخول بنجاح",
      data: result,
    };
  }

  // دعم مسار بديل متوافق مع api_endpoints في تطبيقات الجوال
  @Public()
  @Post("otp/verify")
  @HttpCode(HttpStatus.OK)
  async verifyOtpAlias(@Body() dto: VerifyOtpDto) {
    return this.verifyOtp(dto);
  }

  // مسار سجلات OTP محمي بالمصادقة والصلاحيات الإدارية المشددة
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get("otp-logs")
  getOtpLogs() {
    return {
      message: "سجل رموز التحقق التشغيلي للمشرفين",
      data: this.authService.getOtpLogs(),
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Get("me")
  async getMe(@CurrentUser() user: User) {
    const fullUser = await this.authService.getMe(user.id);
    return {
      message: "بيانات المستخدم الحالي",
      data: fullUser,
    };
  }

  // ---------------------------------------------------------------------------
  // إدارة الجلسات (Phase 2) — عقد موحد للموبايل
  // ---------------------------------------------------------------------------

  @Public()
  @Post("refresh")
  @HttpCode(HttpStatus.OK)
  async refreshSession(
    @Body() dto: RefreshSessionDto,
    @Req() req?: FastifyRequest,
  ) {
    const result = await this.authService.refreshSession(dto.refreshToken, {
      ip: req?.ip,
      userAgent: req?.headers?.["user-agent"] as string | undefined,
    });
    return {
      message: "تم تجديد الجلسة بنجاح",
      data: result,
    };
  }

  @Public()
  @Post("logout")
  @HttpCode(HttpStatus.OK)
  async logout(@Body() dto: LogoutSessionDto) {
    const result = await this.authService.logout(dto.refreshToken);
    return {
      message: "تم تسجيل الخروج",
      data: result,
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Post("logout-all")
  @HttpCode(HttpStatus.OK)
  async logoutAll(@CurrentUser() user: User) {
    const result = await this.authService.logoutAll(user.id);
    return {
      message: "تم تسجيل الخروج من جميع الأجهزة",
      data: result,
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Get("sessions")
  async listSessions(@CurrentUser() user: User, @Req() req?: FastifyRequest) {
    const currentSessionId = (
      req as unknown as { authSessionId?: string } | undefined
    )?.authSessionId;
    const sessions = await this.authService.listSessions(
      user.id,
      currentSessionId,
    );
    return {
      message: "الجلسات النشطة",
      data: sessions,
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Post("sessions/:id/revoke")
  @HttpCode(HttpStatus.OK)
  async revokeSession(
    @CurrentUser() user: User,
    @Param("id") sessionId: string,
  ) {
    const result = await this.authService.revokeSessionOwnedByUser(
      user.id,
      sessionId,
    );
    return {
      message: result.revoked
        ? "تم إبطال الجلسة"
        : "الجلسة غير موجودة أو لا تخصك",
      data: result,
    };
  }
}

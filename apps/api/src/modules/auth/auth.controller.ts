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
import { BypassOtpDto, RequestOtpDto, VerifyOtpDto } from "./dto/auth.dto";
import { LogoutSessionDto, RefreshSessionDto } from "./dto/session.dto";
import { Public, Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import { UserRole } from "@qatfa/shared-types";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from "@nestjs/swagger";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Authentication & Sessions (المصادقة والجلسات)")
@Controller("auth")
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post("request-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "طلب إرسال رمز تحقق OTP لرقم الهاتف اليمني",
    description: "يقوم بإرسال رمز تحقق OTP مكون من 4 أرقام عبر الرسائل النصية القصيرة بعد التحقق من رقم الهاتف اليمني ومعدل الطلبات.",
  })
  @ApiResponse({
    status: 200,
    description: "تم إرسال رمز التحقق بنجاح",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: "رقم الهاتف غير صالح أو غير يمني",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 429,
    description: "تم تجاوز الحد المسموح به من المحاولات (Cooldown)",
    type: ApiErrorResponseDto,
  })
  async requestOtp(@Body() dto: RequestOtpDto, @Req() req?: FastifyRequest) {
    const clientIp = req?.ip;
    const result = await this.authService.requestOtp(
      dto.phoneNumber,
      dto.fullName,
      clientIp,
      // دعم أصلي: mode=register لإعلان نية إنشاء حساب. غيابه تعني "دخول"
      // ولا يُفرض عليه فحص "حساب واحد لكل رقم" (حتى لا تتأثر التطبيقات القائمة).
      String(dto.mode ?? "").toLowerCase() === "register" ? "register" : "login",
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
  @ApiOperation({
    summary: "طلب رمز OTP (مسار بديل متوافق مع تطبيقات الجوال)",
    description: "نقطة نهاية بديلة تطابق مسار otp/request في تطبيقات الجوال القديمة والحديثة.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, type: ApiErrorResponseDto })
  @ApiResponse({ status: 429, type: ApiErrorResponseDto })
  async requestOtpAlias(@Body() dto: RequestOtpDto, @Req() req?: FastifyRequest) {
    return this.requestOtp(dto, req);
  }

  @Public()
  @Post("verify-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "التحقق من رمز OTP وإصدار جلسة مصادقة للمستخدم",
    description: "يتحقق من صحة وصلاحية رمز OTP ويصدر Access Token وRefresh Token مع بيانات المستخدم ودوره في المنصة.",
  })
  @ApiResponse({
    status: 200,
    description: "تم التحقق وتسجيل الدخول بنجاح مع إصدار الجلسة",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: "البيانات المدخلة غير مكتملة أو غير صالحة",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 401,
    description: "رمز التحقق غير صحيح أو انتهت صلاحيته",
    type: ApiErrorResponseDto,
  })
  async verifyOtp(@Body() dto: VerifyOtpDto) {
    const result = await this.authService.verifyOtp(
      dto.phoneNumber,
      dto.code,
      dto.fullName,
      dto.role,
      undefined,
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
  @ApiOperation({
    summary: "التحقق من رمز OTP (مسار بديل متوافق مع تطبيقات الجوال)",
    description: "نقطة نهاية بديلة تطابق مسار otp/verify في تطبيقات الجوال.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, type: ApiErrorResponseDto })
  async verifyOtpAlias(@Body() dto: VerifyOtpDto) {
    return this.verifyOtp(dto);
  }


  @Public()
  @Post("bypass-otp")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "دخول/إنشاء حساب مباشر مع تخطي رمز التحقق OTP (مرحلة التطوير)",
    description:
      "ينشئ الحساب إن لم يكن موجوداً (أو يرفض 409 GO_TO_LOGIN عند التسجيل برقم قائم) ويُصدر جلسة مصادقة مباشرة بدون شاشة تحقق OTP أثناء التطوير.",
  })
  @ApiResponse({
    status: 200,
    description: "تم تسجيل الدخول أو إنشاء الحساب بنجاح",
    type: StandardSuccessResponseDto,
  })
  @ApiResponse({
    status: 400,
    description: "رقم الهاتف غير صالح",
    type: ApiErrorResponseDto,
  })
  @ApiResponse({
    status: 409,
    description: "الرقم مسجل مسبقاً عند محاولة التسجيل (GO_TO_LOGIN)",
    type: ApiErrorResponseDto,
  })
  async bypassOtp(@Body() dto: BypassOtpDto, @Req() req?: FastifyRequest) {
    const intent =
      String(dto.mode ?? "").toLowerCase() === "register"
        ? "register"
        : "login";
    const result = await this.authService.bypassOtpAuth(
      dto.phoneNumber,
      dto.fullName,
      dto.role,
      intent,
      {
        ip: req?.ip,
        userAgent: req?.headers?.["user-agent"] as string | undefined,
      },
    );
    return {
      message:
        intent === "register"
          ? "تم إنشاء الحساب وتسجيل الدخول بنجاح"
          : "تم تسجيل الدخول بنجاح",
      data: result,
    };
  }

  // مسار سجلات OTP محمي بالمصادقة والصلاحيات الإدارية المشددة
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get("otp-logs")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "سجل رموز OTP التشغيلي للمشرفين",
    description: "استعراض سجل رموز OTP الأخيرة لأغراض الدعم الفني والتدقيق، مقيد بالمشرفين فقط.",
  })
  @ApiResponse({ status: 200, description: "سجل رموز التحقق", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  @ApiResponse({ status: 403, description: "صلاحية غير كافية (يتطلب دور ADMIN)", type: ApiErrorResponseDto })
  getOtpLogs() {
    return {
      message: "سجل رموز التحقق التشغيلي للمشرفين",
      data: this.authService.getOtpLogs(),
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Get("me")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "جلب بيانات المستخدم الحالي المصادق عليه",
    description: "إرجاع كامل بيانات الملف الشخصي والصلاحيات للمستخدم صاحب الـ Access Token الحالي.",
  })
  @ApiResponse({ status: 200, description: "بيانات المستخدم الحالي", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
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
  @ApiOperation({
    summary: "تجديد جلسة المصادقة عبر Refresh Token وتدوير الرمز",
    description: "إصدار Access Token جديد وتدوير Refresh Token لمنع هجمات إعادة الاستخدام، يدعم تطبيقات الجوال.",
  })
  @ApiResponse({ status: 200, description: "تم تجديد الجلسة بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "رمز التجديد غير صالح أو منتهي الصلاحية أو مستخدم سابقاً", type: ApiErrorResponseDto })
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
  @ApiOperation({
    summary: "تسجيل الخروج وإبطال جلسة المستخدم في الخادم",
    description: "إبطال Refresh Token في قاعدة البيانات وجعل الجلسة غير قابلة للتجديد (Idempotent).",
  })
  @ApiResponse({ status: 200, description: "تم تسجيل الخروج بنجاح", type: StandardSuccessResponseDto })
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
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تسجيل الخروج من جميع الأجهزة وإبطال كافة الجلسات النشطة",
    description: "إلغاء وإبطال كافة الجلسات المفتوحة للمستخدم على كافة الأجهزة لأغراض الأمان عند الاشتباه باختراق الحساب.",
  })
  @ApiResponse({ status: 200, description: "تم تسجيل الخروج من كافة الأجهزة", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  async logoutAll(@CurrentUser() user: User) {
    const result = await this.authService.logoutAll(user.id);
    return {
      message: "تم تسجيل الخروج من جميع الأجهزة",
      data: result,
    };
  }

  @UseGuards(AuthGuard("jwt"))
  @Get("sessions")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "استعراض قائمة الجلسات والأجهزة النشطة للمستخدم",
    description: "جلب قائمة بكافة الأجهزة والجلسات المفتوحة مع تفاصيل الجهاز وعنوان IP وآخر ظهور ومؤشر الجلسة الحالية.",
  })
  @ApiResponse({ status: 200, description: "قائمة الجلسات النشطة", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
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
  @ApiBearerAuth()
  @ApiOperation({
    summary: "إبطال جلسة محددة من جلسات المستخدم",
    description: "إبطال جلسة جهاز محدد يمتلكه المستخدم وإخراجه فوراً.",
  })
  @ApiParam({ name: "id", description: "معرف الجلسة المراد إبطالها", example: "sess-12345" })
  @ApiResponse({ status: 200, description: "تم إبطال الجلسة بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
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

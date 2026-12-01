import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UnauthorizedException,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import type { FastifyReply, FastifyRequest } from "fastify";
import { UserRole } from "@qatfa/shared-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { Public, Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { User } from "../../database/entities/user.entity";
import { AuthService } from "../auth/auth.service";
import {
  clearAdminRefreshCookie,
  readAdminRefreshCookie,
  setAdminRefreshCookie,
} from "../auth/admin-refresh-cookie";
import { AdminPasswordDto } from "./dto/admin-auth.dto";
import {
  AuditLogsQueryDto,
  BookingsQueryDto,
  CreateGovernorateDto,
  CreateMarketDto,
  ModerateReportDto,
  ReportsQueryDto,
  SellersQueryDto,
  SendBroadcastDto,
  SupportTicketsQueryDto,
  ToggleMarketDto,
  UpdateBookingDto,
  UpdateSellerDto,
  UpdateSettingsDto,
  UpdateSupportTicketDto,
  UpdateUserDto,
  UpdateVerificationDto,
  UsersQueryDto,
  VerificationsQueryDto,
} from "./dto/admin-management.dto";
import { AdminService } from "./admin.service";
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

@ApiTags("Admin Dashboard (لوحة التحكم والإدارة)")
@Controller("admin")
export class AdminController {
  constructor(
    private readonly adminService: AdminService,
    private readonly authService: AuthService,
  ) {}

  @Public()
  @Get("auth/status")
  @ApiOperation({ summary: "التحقق من حالة حساب الإدارة الأولي وكلمة المرور" })
  @ApiResponse({ status: 200, description: "حالة التفعيل والملف الإداري" })
  getAuthStatus() {
    return this.adminService.getAuthStatus();
  }

  @Public()
  @Post("auth/claim")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تفعيل حساب الإدارة الأولي لأول مرة بكلمة مرور قوية" })
  @ApiResponse({ status: 200, description: "تم تفعيل الحساب وتثبيت الكوكي الآمن" })
  async claimAdmin(
    @Body() dto: AdminPasswordDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.adminService.claimAdminAccount(dto.password);
    setAdminRefreshCookie(reply, result.refreshToken, req);
    return {
      message: "تم تفعيل حساب الإدارة",
      data: this.publicAdminSession(result),
    };
  }

  @Public()
  @Post("auth/login")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تسجيل الدخول للوحة التحكم الإدارية عبر كلمة المرور" })
  @ApiResponse({ status: 200, description: "تم تسجيل الدخول بنجاح" })
  async loginAdmin(
    @Body() dto: AdminPasswordDto,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const result = await this.adminService.loginAdmin(dto.password);
    setAdminRefreshCookie(reply, result.refreshToken, req);
    return {
      message: "تم تسجيل الدخول بنجاح",
      data: this.publicAdminSession(result),
    };
  }

  /**
   * استعادة الجلسة بعد تحديث الصفحة: يقرأ Refresh Token من HttpOnly Cookie
   * ويعيد Access Token جديداً (في الذاكرة) مع تدوير الكوكي.
   */
  @Public()
  @Post("auth/refresh")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تجديد جلسة الإدارة وتدوير HttpOnly Refresh Cookie" })
  @ApiResponse({ status: 200, description: "تم تجديد جلسة الإدارة" })
  async refreshAdminSession(
    @Body() _emptyBody: Record<string, unknown> | undefined,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const refreshToken = readAdminRefreshCookie(req);
    if (!refreshToken) {
      clearAdminRefreshCookie(reply, req);
      throw new UnauthorizedException({
        statusCode: 401,
        code: "INVALID_REFRESH_TOKEN",
        message: "لا توجد جلسة إدارة نشطة",
      });
    }
    try {
      const result = await this.authService.refreshSession(refreshToken, {
        ip: req.ip,
        userAgent: req.headers["user-agent"] as string | undefined,
      });

      // منع استخدام جلسة مستخدم عادي على لوحة الإدارة (Scope isolation)
      const admin = await this.adminService.getAdminById(result.user.id);
      if (!admin || result.session.platform !== "admin") {
        throw new Error("NOT_ADMIN_SCOPE");
      }

      setAdminRefreshCookie(reply, result.refreshToken, req);
      return {
        message: "تم تجديد جلسة الإدارة",
        data: {
          token: result.accessToken,
          accessToken: result.accessToken,
          tokenType: result.tokenType,
          accessTokenExpiresIn: result.accessTokenExpiresIn,
          user: this.adminService.mapAdminUser(admin),
        },
      };
    } catch {
      clearAdminRefreshCookie(reply, req);
      throw new UnauthorizedException({
        statusCode: 401,
        code: "SESSION_REVOKED",
        message: "انتهت جلسة الإدارة، يرجى تسجيل الدخول مجددًا",
      });
    }
  }

  /** إبطال جلسة الإدارة على الخادم + مسح الكوكي (Idempotent) */
  @Public()
  @Post("auth/logout")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: "تسجيل الخروج وإبطال جلسة الإدارة ومسح الكوكي" })
  @ApiResponse({ status: 200, description: "تم تسجيل الخروج" })
  async logoutAdmin(
    @Body() _emptyBody: Record<string, unknown> | undefined,
    @Req() req: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const refreshToken = readAdminRefreshCookie(req);
    const result = await this.authService.logout(refreshToken);
    clearAdminRefreshCookie(reply, req);
    return {
      message: "تم تسجيل الخروج",
      data: { revoked: result.revoked },
    };
  }

  /** جلسة الإدارة الحالية (للاستعادة بعد التحديث إن وُجد Access في الذاكرة) */
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("auth/me")
  @ApiBearerAuth()
  @ApiOperation({ summary: "جلب بيانات جلسة المشرف الحالية" })
  @ApiResponse({ status: 200, description: "جلسة الإدارة الحالية" })
  async getAdminMe(@CurrentUser() user: User) {
    const admin = await this.adminService.getAdminById(user.id);
    if (!admin) {
      throw new UnauthorizedException("الحساب الإداري غير مصرح له");
    }
    return {
      message: "جلسة الإدارة الحالية",
      data: { user: this.adminService.mapAdminUser(admin) },
    };
  }

  private publicAdminSession(result: {
    token: string;
    accessToken: string;
    tokenType: string;
    accessTokenExpiresIn: number;
    session: { id: string; platform: string };
    user: unknown;
  }) {
    return {
      token: result.accessToken,
      accessToken: result.accessToken,
      tokenType: result.tokenType,
      accessTokenExpiresIn: result.accessTokenExpiresIn,
      session: result.session,
      user: result.user,
    };
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get("auth/otp-logs")
  @ApiBearerAuth()
  @ApiOperation({ summary: "سجل رموز OTP التشغيلي للمشرفين" })
  getPublicOtpLogs() {
    return {
      message: "سجل رموز التحقق (OTP) للمشرفين",
      data: this.adminService.getOtpLogs(),
    };
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get("otp-logs")
  @ApiBearerAuth()
  @ApiOperation({ summary: "سجل رموز OTP التشغيلي للمشرفين (مسار بديل)" })
  getOtpLogs() {
    return {
      message: "سجل رموز التحقق (OTP) للمشرفين",
      data: this.adminService.getOtpLogs(),
    };
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("dashboard")
  @ApiBearerAuth()
  @ApiOperation({ summary: "إحصائيات ومؤشرات لوحة القيادة الإدارية KPIs" })
  getDashboard(@Query("range") range?: string) {
    return this.adminService.getDashboardSummary(range);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("verifications")
  @ApiBearerAuth()
  @ApiOperation({ summary: "استعراض طلبات توثيق التجار والمفارش والأسواق" })
  getVerifications(@Query() query: VerificationsQueryDto) {
    return this.adminService.getVerifications({
      search: query.search,
      status: query.status,
      type: query.type,
      page: query.page != null ? String(query.page) : undefined,
      limit: query.limit != null ? String(query.limit) : undefined,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Patch("verifications/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث حالة طلب التوثيق (قبول / رفض / طلب معلومات)" })
  @ApiParam({ name: "id", description: "معرف طلب التوثيق" })
  updateVerification(
    @Param("id") id: string,
    @Body() body: UpdateVerificationDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.updateVerificationStatus(
      id,
      body.action,
      user.fullName,
      body.notes,
    );
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("users")
  @ApiBearerAuth()
  @ApiOperation({ summary: "استعراض مستخدمي المنصة وتصفيتهم" })
  getUsers(@Query() query: UsersQueryDto) {
    return this.adminService.getUsers({
      search: query.search,
      role: query.role,
      status: query.status,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch("users/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تعديل حالة حساب المستخدم وصلاحياته" })
  @ApiParam({ name: "id", description: "معرف المستخدم" })
  updateUser(
    @Param("id") id: string,
    @Body() body: UpdateUserDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.updateUser(id, body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("sellers")
  @ApiBearerAuth()
  @ApiOperation({ summary: "استعراض قائمة المقاوته والبائعين" })
  getSellers(@Query() query: SellersQueryDto) {
    return this.adminService.getSellers({
      search: query.search,
      verified: query.verified,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Patch("sellers/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث بيانات مفرش البائع وشارة التوثيق" })
  @ApiParam({ name: "id", description: "معرف البائع" })
  updateSeller(
    @Param("id") id: string,
    @Body() body: UpdateSellerDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.updateSeller(id, body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("geo")
  @ApiBearerAuth()
  @ApiOperation({ summary: "نظرة عامة على التقسيمات الجغرافية والأسواق النشطة للإدارة" })
  getGeoOverview() {
    return this.adminService.getGeoOverview();
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post("geo/governorates")
  @ApiBearerAuth()
  @ApiOperation({ summary: "إضافة محافظة جديدة وتحديد عملتها الرسمية" })
  createGovernorate(
    @Body() body: CreateGovernorateDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.createGovernorate(body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post("geo/markets")
  @ApiBearerAuth()
  @ApiOperation({ summary: "إضافة سوق قات جديد وتحديد إحداثياته" })
  createMarket(
    @Body() body: CreateMarketDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.createMarket(body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch("geo/markets/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تبديل حالة نشاط السوق (تفعيل / تعطيل)" })
  @ApiParam({ name: "id", description: "معرف السوق" })
  toggleMarket(
    @Param("id") id: string,
    @Body() body: ToggleMarketDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.toggleMarket(
      parseInt(id, 10),
      body.isActive,
      user.fullName,
    );
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("bookings")
  @ApiBearerAuth()
  @ApiOperation({ summary: "استعراض طلبات الحجز الحقيقية عبر المنصة" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async getBookings(@Query() query: BookingsQueryDto) {
    return { data: await this.adminService.getBookings({
      search: query.search,
      status: query.status,
    }) };
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Patch("bookings/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث حالة طلب حجز (SEEN/WITHDRAWN) والمخزون" })
  @ApiParam({ name: "id", description: "معرف طلب الحجز" })
  async updateBooking(
    @Param("id") id: string,
    @Body() body: UpdateBookingDto,
    @CurrentUser() user: User,
  ) {
    return {
      data: await this.adminService.updateBookingStatus(id, body, user.fullName),
    };
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("reports")
  @ApiBearerAuth()
  @ApiOperation({ summary: "استعراض بلاغات المستخدمين وشكاوى الجودة" })
  getReports(@Query() query: ReportsQueryDto) {
    return this.adminService.getReports({
      search: query.search,
      status: query.status,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Patch("reports/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "اتخاذ إجراء إشرافي على البلاغ (حجب عرض / إنذار / حظر)" })
  @ApiParam({ name: "id", description: "معرف البلاغ" })
  moderateReport(
    @Param("id") id: string,
    @Body() body: ModerateReportDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.moderateReport(
      id,
      { action: body.action, notes: body.notes },
      user.fullName,
    );
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("analytics")
  @ApiBearerAuth()
  @ApiOperation({ summary: "التحليلات والمؤشرات البيانية للمنصة" })
  getAnalytics(@Query("range") range?: string) {
    return this.adminService.getAnalytics(range);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Get("settings")
  @ApiBearerAuth()
  @ApiOperation({ summary: "إعدادات المنصة وإصدارات التطبيق" })
  getSettings() {
    return this.adminService.getSystemSettings();
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Patch("settings")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث إعدادات المنصة وسياسات الإصدارات وتحديث التطبيق" })
  updateSettings(
    @Body() body: UpdateSettingsDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.updateSystemSettings(body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post("notifications/broadcast")
  @ApiBearerAuth()
  @ApiOperation({ summary: "إرسال إشعار عام فوري للمستخدمين أو التجار" })
  sendBroadcast(
    @Body() body: SendBroadcastDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.dispatchBroadcast(body, user.fullName);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("audit-logs")
  @ApiBearerAuth()
  @ApiOperation({ summary: "سجل العمليات والتدقيق الأمني للمشرفين" })
  getAuditLogs(@Query() query: AuditLogsQueryDto) {
    return this.adminService.getAuditLogs({
      search: query.search,
      badge: query.badge,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("support")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تذاكر الدعم الفني وخدمة العملاء" })
  getSupportTickets(@Query() query: SupportTicketsQueryDto) {
    return this.adminService.getSupportTickets({
      search: query.search,
      status: query.status,
    });
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Patch("support/:id")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث حالة تذكرة الدعم والرد عليها" })
  @ApiParam({ name: "id", description: "معرف تذكرة الدعم" })
  updateSupportTicket(
    @Param("id") id: string,
    @Body() body: UpdateSupportTicketDto,
    @CurrentUser() user: User,
  ) {
    return this.adminService.updateSupportTicket(id, body, user.fullName);
  }
}

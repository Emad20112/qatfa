import { Controller, Get, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { SystemService } from "./system.service";
import { Public } from "../../common/decorators/roles.decorator";
import { DatabaseHealthService } from "../../database/database-health.service";
import { AppVersionQueryDto } from "./dto/app-version-query.dto";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";

@ApiTags("System & Health (النظام والصحة والإصدارات)")
@Controller("system")
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly databaseHealth: DatabaseHealthService,
  ) {}

  @Public()
  @Get("app-version")
  @ApiOperation({ summary: "التحقق من إصدار التطبيق وسياسة التحديث (مرن / إلزامي / رقعة)" })
  @ApiResponse({ status: 200, description: "بيانات الإصدار وسياسة التحديث" })
  async checkAppVersion(@Query() query: AppVersionQueryDto) {
    return this.systemService.checkVersion({
      platform: query.platform,
      currentVersion: query.currentVersion,
      buildNumber: query.buildNumber,
      installerStore: query.installerStore,
    });
  }

  /**
   * Liveness: هل العملية حية؟ لا يعتمد على قاعدة البيانات، حتى لا يُعاد
   * تشغيل الحاوية بسبب تعثر قاعدة البيانات المؤقت.
   */
  @Public()
  @Get("health")
  @ApiOperation({ summary: "فحص حيوية التطبيق (Liveness Probe)" })
  @ApiResponse({ status: 200, description: "الخدمة قيد التشغيل" })
  async healthCheck() {
    return {
      ...this.databaseHealth.liveness(),
      service: "Qatfa Fastify API",
    };
  }

  /**
   * Readiness: هل التطبيق جاهز لاستقبال الطلبات؟ يعتمد على اتصال PostgreSQL
   * واكتمال الـ Migrations، ويُعيد 503 عند عدم الجاهزية.
   */
  @Public()
  @Get("readiness")
  @ApiOperation({ summary: "فحص جاهزية التطبيق وقاعدة البيانات (Readiness Probe)" })
  @ApiResponse({ status: 200, description: "التطبيق وقاعدة البيانات والمهاجرات جاهزة" })
  @ApiResponse({ status: 503, description: "الخدمة غير جاهزة بعد" })
  async readinessCheck(@Res({ passthrough: true }) reply: FastifyReply) {
    const result = await this.databaseHealth.readiness();
    if (!result.ready) {
      reply.code(503);
    }
    return {
      status: result.ready ? "READY" : "NOT_READY",
      timestamp: new Date().toISOString(),
      checks: {
        database: {
          status: result.database === "up" ? "UP" : "DOWN",
          latencyMs: result.latencyMs,
        },
        migrations: {
          status: result.migrations === "complete" ? "UP" : "DOWN",
          pending: result.pendingMigrations.length,
        },
      },
    };
  }
}

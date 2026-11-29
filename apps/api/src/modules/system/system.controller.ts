import { Controller, Get, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { SystemService } from "./system.service";
import { Public } from "../../common/decorators/roles.decorator";
import { DatabaseHealthService } from "../../database/database-health.service";

@Controller("system")
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly databaseHealth: DatabaseHealthService,
  ) {}

  @Public()
  @Get("app-version")
  async checkAppVersion(
    @Query("platform") platform?: string,
    @Query("currentVersion") currentVersion?: string,
    @Query("buildNumber") buildNumber?: string,
    @Query("installerStore") installerStore?: string,
  ) {
    return this.systemService.checkVersion({
      platform,
      currentVersion,
      buildNumber,
      installerStore,
    });
  }

  /**
   * Liveness: هل العملية حية؟ لا يعتمد على قاعدة البيانات، حتى لا يُعاد
   * تشغيل الحاوية بسبب تعثر قاعدة البيانات المؤقت.
   */
  @Public()
  @Get("health")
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

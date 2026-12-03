import { Controller, Get, Query, Res } from "@nestjs/common";
import type { FastifyReply } from "fastify";
import { SystemService } from "./system.service";
import { Public } from "../../common/decorators/roles.decorator";
import { DatabaseHealthService } from "../../database/database-health.service";
import { RedisService } from "../../common/redis/redis.service";
import { AppVersionQueryDto } from "./dto/app-version-query.dto";
import { ApiTags, ApiOperation, ApiResponse } from "@nestjs/swagger";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("System & Health (النظام والصحة والإصدارات)")
@Controller("system")
export class SystemController {
  constructor(
    private readonly systemService: SystemService,
    private readonly databaseHealth: DatabaseHealthService,
    private readonly redisService: RedisService,
  ) {}

  @Public()
  @Get("app-version")
  @ApiOperation({
    summary: "التحقق من إصدار التطبيق وسياسة التحديث (مرن / إلزامي / رقعة)",
    description: "فحص إصدار تطبيق الموبايل الحالي ومقارنته بالإصدار الأدنى المعتمد وتوجيه المستخدم للتحميل المباشر أو عبر تيليجرام أو المتجر.",
  })
  @ApiResponse({ status: 200, description: "بيانات الإصدار وسياسة التحديث", type: StandardSuccessResponseDto })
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
  @ApiOperation({
    summary: "فحص حيوية التطبيق (Liveness Probe)",
    description: "فحص حيوي خفيف لا يتصل بقاعدة البيانات، مخصص لـ Kubernetes أو Docker Healthcheck للتأكد من استجابة خادم Fastify.",
  })
  @ApiResponse({ status: 200, description: "الخدمة قيد التشغيل", type: StandardSuccessResponseDto })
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
  @ApiOperation({
    summary: "فحص جاهزية التطبيق وقاعدة البيانات (Readiness Probe)",
    description: "فحص عميق يتأكد من اتصال PostgreSQL واكتمال تطبيق كافة الـ TypeORM Migrations، ويرد بـ 503 عند عدم الجاهزية.",
  })
  @ApiResponse({ status: 200, description: "التطبيق وقاعدة البيانات والمهاجرات جاهزة", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 503, description: "الخدمة غير جاهزة بعد", type: ApiErrorResponseDto })
  async readinessCheck(@Res({ passthrough: true }) reply: FastifyReply) {
    const result = await this.databaseHealth.readiness();
    if (!result.ready) {
      reply.code(503);
    }
    // Redis كاش وRate Limiting: فشله لا يمنع تقديم الخدمة (Fallback+TTL)،
    // لذا لا نُسقط الجاهزية بسببه — نُبلّغ عن حالته بوضوح فقط.
    const redis = await this.redisService.checkHealth();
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
        redis: {
          status: redis.status,
          latencyMs: redis.latencyMs,
          ...(redis.status === "DOWN" && redis.error
            ? { error: redis.error }
            : {}),
        },
      },
    };
  }
}

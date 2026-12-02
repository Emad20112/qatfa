/**
 * مصنع تطبيق NestJS — نقطة إنشاء واحدة مشتركة بين:
 *   - التطبيق المحلي/الدائم (src/main.ts عبر `app.listen`)
 *   - بيئة Vercel Serverless (api/index.ts عبر `app.init` + handler)
 *
 * السبب: Vercel لا يسمح بعملية مستمعة دائمة، فأي استدعاء لـ `app.listen()`
 * داخل الدالة يُسقط الاستدعاء بـ FUNCTION_INVOCATION_FAILED (وهو ما كان يحدث).
 * كل الإعدادات (helmet, compress, prefix, pipes, filters, swagger) تعيش هنا
 * حتى لا تتفرّع نسختان تختلفان مع الوقت.
 */
import { NestFactory } from "@nestjs/core";
import {
  FastifyAdapter,
  NestFastifyApplication,
} from "@nestjs/platform-fastify";
import { ValidationPipe, Logger, RequestMethod } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import helmet from "@fastify/helmet";
import compress from "@fastify/compress";
import fastifyStatic from "@fastify/static";
import { AppModule } from "./app.module";
import { TransformInterceptor } from "./common/interceptors/transform.interceptor";
import { AllExceptionsFilter } from "./common/filters/http-exception.filter";
import { VersionCheckGuard } from "./common/guards/version-check.guard";
import { resolveAdminDistPath } from "./common/spa.controller";

export interface QatfaAppContext {
  app: NestFastifyApplication;
  configService: ConfigService;
  port: number;
  host: string;
  apiPrefix: string;
}

export async function createQatfaApp(
  options: {
    registerStaticFiles?: boolean;
    nestFactory?: typeof NestFactory;
  } = {},
): Promise<QatfaAppContext> {
  const trustProxyEnv = process.env.TRUST_PROXY;
  const trustProxy =
    trustProxyEnv === "true"
      ? true
      : trustProxyEnv && trustProxyEnv !== "false"
        ? trustProxyEnv
        : false;

  const fastifyAdapter = new FastifyAdapter({
    logger: false,
    trustProxy,
    // Vercel يحدّ مدة الاستدعاء؛ نغلق الاتصالات الخاملة بسرعة بدل تعليقها.
    keepAliveTimeout: 5000,
  });

  const nestFactory = options.nestFactory ?? NestFactory;
  const app = await nestFactory.create<NestFastifyApplication>(
    AppModule,
    fastifyAdapter,
    // نتحكم نحن بفشل الإقلاع: بدلاً من process.exit الصامت من Nest،
    // نرمي الخطأ ليُطبع سبب آمن موحّد في المعالج.
    { abortOnError: false },
  );

  const configService = app.get(ConfigService);
  const port = parseInt(String(configService.get("PORT", 3000)), 10) || 3000;
  const host = configService.get<string>("HOST", "0.0.0.0");
  const apiPrefix = configService.get<string>("API_PREFIX", "api/v1");

  await app.register(helmet, { contentSecurityPolicy: false });
  await app.register(compress as any, {
    encodings: ["br", "gzip", "deflate"],
    threshold: 1024,
  });

  const httpAdapter = app.getHttpAdapter();
  const fastifyInstance = httpAdapter.getInstance();
  fastifyInstance.addHook(
    "onRequest",
    (req: any, _reply: any, done: () => void) => {
      req.startTime = process.hrtime.bigint();
      done();
    },
  );
  fastifyInstance.addHook(
    "onSend",
    (req: any, reply: any, payload: any, done: () => void) => {
      if (req.startTime) {
        const elapsedMs = Number(process.hrtime.bigint() - req.startTime) / 1e6;
        reply.header("Server-Timing", `total;dur=${elapsedMs.toFixed(2)}`);
      }
      done();
    },
  );

  // ملفات لوحة التحكم الثابتة غير متاحة داخل دالة serverless.
  if (options.registerStaticFiles !== false) {
    const adminDistPath = resolveAdminDistPath();
    if (adminDistPath) {
      await app.register(fastifyStatic, {
        root: adminDistPath,
        prefix: "/",
        wildcard: false,
        index: false,
      });
    }
  }

  app.enableCors({
    origin: true,
    methods: "GET,HEAD,PUT,PATCH,POST,DELETE,OPTIONS",
    credentials: true,
  });

  // ملاحظة (F6): كل مسارات لوحة التحكم تحت `@Controller("admin")`، لذا لا يوجد
  // أي `GET /bookings` خارج البادئة. أي استثناء خاطئ هنا يُنشئ نقطة نهاية عامة
  // غير محمية بالبادئة — لذلك لا نضيفه.
  app.setGlobalPrefix(apiPrefix, {
    exclude: [
      { path: "/", method: RequestMethod.GET },
      { path: "/users", method: RequestMethod.GET },
      { path: "/sellers", method: RequestMethod.GET },
      { path: "/verifications", method: RequestMethod.GET },
      { path: "/markets", method: RequestMethod.GET },
      { path: "/reports", method: RequestMethod.GET },
      { path: "/analytics", method: RequestMethod.GET },
      { path: "/settings", method: RequestMethod.GET },
      { path: "/audit-logs", method: RequestMethod.GET },
      { path: "/support", method: RequestMethod.GET },
    ],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );
  app.useGlobalInterceptors(new TransformInterceptor());
  app.useGlobalFilters(new AllExceptionsFilter());
  app.useGlobalGuards(new VersionCheckGuard(configService));

  // تشخيص المسارات المفقودة: بدون هذا السجل يبقى سبب 404 غامضاً (هل وصل الطلب
  // إلى Nest ولم يطابق أي مسار، أم أن 404 صادر من طبقة الاستضافة).
  fastifyInstance.setNotFoundHandler((req: any, reply: any) => {
    qatfaBootstrapLogger.warn(
      `404 No route matched: ${req.method} ${String(req.url).split("?")[0]}`,
    );
    return reply.status(404).send({
      success: false,
      statusCode: 404,
      message: "المسار المطلوب غير موجود",
      data: null,
      meta: null,
      pagination: null,
      error: "NOT_FOUND",
    });
  });

  const isProduction = configService.get<string>("NODE_ENV") === "production";
  const publicApiUrl = configService.get<string>(
    "PUBLIC_API_URL",
    "https://qatfa-black.vercel.app",
  );

  const swaggerBuilder = new DocumentBuilder()
    .setTitle("قطفة API - Qatfa RESTful Engine")
    .setDescription(
      "واجهات البرمجة الموحدة والآمنة لمنصة قطفة لتجارة واستكشاف القات في الجمهورية اليمنية",
    )
    .setVersion("1.0.0")
    .addBearerAuth(
      {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
        name: "Authorization",
        description: "أدخل رمز JWT Access Token للمصادقة",
        in: "header",
      },
      "defaultBearerAuth",
    )
    .addBearerAuth()
    .addTag("Authentication & Sessions (المصادقة والجلسات)")
    .addTag("Products (القطفات والمنتجات)")
    .addTag("Stores (المتاجر والمفارش)")
    .addTag("Users (المستخدمين)")
    .addTag("Feedback & Moderation (التقييمات والبلاغات)")
    .addTag("Geo & Locations (الجغرافيا والأسواق)")
    .addTag("Storage (Cloudflare R2 والتخزين السحابي)")
    .addTag("System & Health (النظام والصحة والإصدارات)")
    .addTag("Admin Dashboard (لوحة التحكم والإدارة)")
    .addTag("Booking Requests (طلبات الحجز)")
    .addTag("Follow & Favorites (المتابعة والمفضلة)")
    .addTag("Seller Interactions (مركز تفاعلات البائع)")
    .addTag("Notifications (الإشعارات)")
    .addTag("Product Events (المشاهدات والنقرات)");

  if (isProduction) {
    swaggerBuilder.addServer(publicApiUrl, "خادم الإنتاج الرسمي (HTTPS)");
  } else {
    swaggerBuilder.addServer(`http://${host}:${port}`, "خادم التطوير المحلي");
    swaggerBuilder.addServer(publicApiUrl, "خادم الإنتاج (HTTPS)");
  }

  const document = SwaggerModule.createDocument(
    app as any,
    swaggerBuilder.build(),
  );
  SwaggerModule.setup("docs", app as any, document, {
    swaggerOptions: {
      persistAuthorization: true,
      docExpansion: "none",
      filter: true,
    },
    customSiteTitle: "توثيق واجهات برمجة قطفة - Qatfa OpenAPI Specs",
  });

  return { app, configService, port, host, apiPrefix };
}

/** رسالة آمنة لخطأ الإقلاع — لا تُظهر سلاسل الاتصال أو كلمات المرور. */
export function redactStartupError(error: unknown): string {
  const raw = error instanceof Error ? error.message : String(error);
  return raw
    .replace(/postgres(ql)?:\/\/[^\s"']+/gi, "postgres://[REDACTED]")
    .replace(/password=[^\s&"']+/gi, "password=[REDACTED]");
}

export const qatfaBootstrapLogger = new Logger("QatfaBootstrap");

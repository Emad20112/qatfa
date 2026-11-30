import test from "node:test";
import assert from "node:assert/strict";
import { NestFactory } from "@nestjs/core";
import { FastifyAdapter } from "@nestjs/platform-fastify";
import { DocumentBuilder, SwaggerModule } from "@nestjs/swagger";
import { AppModule } from "../dist/app.module.js";

test("Swagger/OpenAPI Documentation Verification", async (t) => {
  // Build and verify Swagger specification
  await t.test("ينشئ وثيقة Swagger/OpenAPI مطابقة لكافة وحدات ومسارات النظام", async () => {
    process.env.NODE_ENV = "test";
    process.env.DB_HOST = "localhost";
    process.env.DB_PASSWORD = "test_password";
    process.env.JWT_SECRET = "test_secret_key_minimum_32_characters_long_1234";
    process.env.ADMIN_PASSCODE = "test_admin_passcode_minimum_16_chars";
    process.env.SUPABASE_URL = "https://mock.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "mock_key";

    // Fastify adapter without network listen
    const adapter = new FastifyAdapter();
    const app = await NestFactory.create(AppModule, adapter, { logger: false });

    const config = new DocumentBuilder()
      .setTitle("قطفة API")
      .setDescription("OpenAPI Spec Test")
      .setVersion("1.0.0")
      .addBearerAuth()
      .build();

    const document = SwaggerModule.createDocument(app, config);

    assert.ok(document, "يجب أن يتم إنشاء وثيقة Swagger بنجاح");
    assert.ok(document.paths, "يجب أن تحتوي الوثيقة على مسارات paths");

    // تحقق من وجود مسارات الوحدات الأساسية
    const paths = Object.keys(document.paths);
    assert.ok(paths.some((p) => p.includes("auth")), "يجب توثيق مسارات المصادقة auth");
    assert.ok(paths.some((p) => p.includes("products")), "يجب توثيق مسارات المنتجات products");
    assert.ok(paths.some((p) => p.includes("stores")), "يجب توثيق مسارات المتاجر stores");
    assert.ok(paths.some((p) => p.includes("users")), "يجب توثيق مسارات المستخدمين users");
    assert.ok(paths.some((p) => p.includes("feedback")), "يجب توثيق مسارات البلاغات والتقييمات feedback");
    assert.ok(paths.some((p) => p.includes("system")), "يجب توثيق مسارات النظام والصحة system");
    assert.ok(paths.some((p) => p.includes("geo")), "يجب توثيق مسارات الجغرافيا geo");
    assert.ok(paths.some((p) => p.includes("storage")), "يجب توثيق مسارات التخزين storage");
    assert.ok(paths.some((p) => p.includes("admin")), "يجب توثيق مسارات لوحة الإدارة admin");

    await app.close();
  });
});

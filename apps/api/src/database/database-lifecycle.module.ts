/**
 * DatabaseLifecycleModule — يسجّل حارس الإقلاع وخدمة الفحوصات.
 *
 * لا ينفّذ أي Migration. عند اكتمال تهيئة التطبيق:
 *  - يتحقق من الاتصال بـ PostgreSQL (مع إعادة محاولة محدودة).
 *  - يتحقق من حالة الـ Migrations.
 *  - يوقف الإقلاع إذا كان Schema متأخرة وسياسة البيئة تفرض ذلك.
 */
import { Global, Module } from "@nestjs/common";
import { DatabaseModule } from "./database.module";
import { DatabaseHealthService } from "./database-health.service";
import { DatabaseInitializerService } from "./database-initializer.service";

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [DatabaseInitializerService, DatabaseHealthService],
  exports: [DatabaseInitializerService, DatabaseHealthService],
})
export class DatabaseLifecycleModule {}

/** يُعاد تصدير الوحدة للاستخدام في AppModule. */
export { DatabaseModule };

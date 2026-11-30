import { DynamicModule, Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { User } from "../../database/entities/user.entity";
import { AuthModule } from "../auth/auth.module";
import { TestSupportController } from "./test-support.controller";

/**
 * وحدة دعم الاختبارات — تُحمَّل فارغة في أي بيئة غير NODE_ENV=test
 * مع DB_ALLOW_IN_MEMORY=true. لا توجد طريقة لتفعيلها في الإنتاج.
 */
@Module({})
export class TestSupportModule {
  static register(): DynamicModule {
    const enabled =
      process.env.NODE_ENV === "test" &&
      String(process.env.DB_ALLOW_IN_MEMORY ?? "").toLowerCase() === "true";

    if (!enabled) {
      return { module: TestSupportModule };
    }

    return {
      module: TestSupportModule,
      imports: [DatabaseModule.forFeature([User]), AuthModule],
      controllers: [TestSupportController],
    };
  }
}

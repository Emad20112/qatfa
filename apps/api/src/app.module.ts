import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from "./database/database.module";
import { DatabaseLifecycleModule } from "./database/database-lifecycle.module";
import { RedisModule } from "./common/redis/redis.module";
import { AuthModule } from "./modules/auth/auth.module";
import { UsersModule } from "./modules/users/users.module";
import { StoresModule } from "./modules/stores/stores.module";
import { ProductsModule } from "./modules/products/products.module";
import { GeoModule } from "./modules/geo/geo.module";
import { SystemModule } from "./modules/system/system.module";
import { AdminModule } from "./modules/admin/admin.module";
import { StorageModule } from "./modules/storage/storage.module";
import { FeedbackModule } from "./modules/feedback/feedback.module";
import { SocialModule } from "./modules/social/social.module";
import { BookingsModule } from "./modules/bookings/bookings.module";
import { NotificationsModule } from "./modules/notifications/notifications.module";
import { SellerInteractionsModule } from "./modules/seller-interactions/seller-interactions.module";
import { OffersModule } from "./modules/offers/offers.module";
import { TestSupportModule } from "./modules/test-support/test-support.module";
import { SpaController } from "./common/spa.controller";

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: [".env", "apps/api/.env"],
    }),
    DatabaseModule.forRoot(),
    DatabaseLifecycleModule,
    RedisModule,
    AuthModule,
    UsersModule,
    StoresModule,
    ProductsModule,
    GeoModule,
    SystemModule,
    AdminModule,
    StorageModule,
    FeedbackModule,
    SocialModule,
    BookingsModule,
    NotificationsModule,
    SellerInteractionsModule,
    OffersModule,
    TestSupportModule.register(),
  ],
  controllers: [SpaController],
})
export class AppModule {}

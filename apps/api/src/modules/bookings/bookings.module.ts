import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { BookingRequest } from "../../database/entities/booking-request.entity";
import { Product } from "../../database/entities/product.entity";
import { Store } from "../../database/entities/store.entity";
import { User } from "../../database/entities/user.entity";
import { Notification } from "../../database/entities/notification.entity";
import { BookingsController } from "./bookings.controller";
import { BookingsService } from "./bookings.service";
import { BookingExpiryScheduler } from "./booking-expiry.job";

@Module({
  imports: [
    DatabaseModule.forFeature([
      BookingRequest,
      Product,
      Store,
      User,
      Notification,
    ]),
  ],
  controllers: [BookingsController],
  providers: [BookingsService, BookingExpiryScheduler],
  exports: [BookingsService],
})
export class BookingsModule {}

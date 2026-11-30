import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { Store } from "../../database/entities/store.entity";
import { StoreFollower } from "../../database/entities/store-follower.entity";
import { Favorite } from "../../database/entities/favorite.entity";
import { ProductViewDaily } from "../../database/entities/product-view-daily.entity";
import { Product } from "../../database/entities/product.entity";
import { Review } from "../../database/entities/review.entity";
import { Report } from "../../database/entities/report.entity";
import { LeadClick } from "../../database/entities/lead-click.entity";
import { BookingRequest } from "../../database/entities/booking-request.entity";
import { BookingsModule } from "../bookings/bookings.module";
import { SellerInteractionsController } from "./seller-interactions.controller";
import { SellerInteractionsService } from "./seller-interactions.service";

@Module({
  imports: [
    DatabaseModule.forFeature([
      Store,
      StoreFollower,
      Favorite,
      ProductViewDaily,
      Product,
      Review,
      Report,
      LeadClick,
      BookingRequest,
    ]),
    BookingsModule,
  ],
  controllers: [SellerInteractionsController],
  providers: [SellerInteractionsService],
  exports: [SellerInteractionsService],
})
export class SellerInteractionsModule {}

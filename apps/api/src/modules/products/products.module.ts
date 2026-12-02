import { Module } from "@nestjs/common";
import { ProductsService } from "./products.service";
import { ProductsController } from "./products.controller";
import { Product } from "../../database/entities/product.entity";
import { Store } from "../../database/entities/store.entity";
import { ProductView } from "../../database/entities/product-view.entity";
import { LeadClick } from "../../database/entities/lead-click.entity";
import { DatabaseModule } from "../../database/database.module";
import { ProductEventsController } from "./product-events.controller";
import { ProductEventsService } from "./product-events.service";
import { Offer } from "../../database/entities/offer.entity";
import { OffersModule } from "../offers/offers.module";

@Module({
  imports: [
    DatabaseModule.forFeature([Product, Store, ProductView, LeadClick, Offer]),
    OffersModule,
  ],
  controllers: [ProductsController, ProductEventsController],
  providers: [ProductsService, ProductEventsService],
  exports: [ProductsService, ProductEventsService],
})
export class ProductsModule {}

import { Module } from "@nestjs/common";
import { ProductsService } from "./products.service";
import { ProductsController } from "./products.controller";
import { Product } from "../../database/entities/product.entity";
import { ProductMedia } from "../../database/entities/product-media.entity";
import { Store } from "../../database/entities/store.entity";
import { ProductView } from "../../database/entities/product-view.entity";
import { LeadClick } from "../../database/entities/lead-click.entity";
import { DatabaseModule } from "../../database/database.module";
import { ProductEventsController } from "./product-events.controller";
import { ProductEventsService } from "./product-events.service";
import { Offer } from "../../database/entities/offer.entity";
import { OffersModule } from "../offers/offers.module";
import { StorageModule } from "../storage/storage.module";
import { VideoPolicyService } from "./video/video-policy.service";
import { ProductVideosService } from "./video/product-videos.service";
import { ProductVideosController } from "./video/product-videos.controller";

@Module({
  imports: [
    DatabaseModule.forFeature([
      Product,
      ProductMedia,
      Store,
      ProductView,
      LeadClick,
      Offer,
    ]),
    OffersModule,
    StorageModule,
  ],
  controllers: [
    ProductsController,
    ProductEventsController,
    ProductVideosController,
  ],
  providers: [
    ProductsService,
    ProductEventsService,
    VideoPolicyService,
    ProductVideosService,
  ],
  exports: [ProductsService, ProductEventsService, ProductVideosService],
})
export class ProductsModule {}

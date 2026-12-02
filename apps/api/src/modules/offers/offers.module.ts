import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { Offer } from "../../database/entities/offer.entity";
import { Product } from "../../database/entities/product.entity";
import { Store } from "../../database/entities/store.entity";
import { OffersController } from "./offers.controller";
import { OffersService } from "./offers.service";

@Module({
  imports: [DatabaseModule.forFeature([Offer, Product, Store])],
  controllers: [OffersController],
  providers: [OffersService],
  exports: [OffersService],
})
export class OffersModule {}
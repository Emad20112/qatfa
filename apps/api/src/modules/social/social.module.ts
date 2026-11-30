import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { StoreFollower } from "../../database/entities/store-follower.entity";
import { Favorite } from "../../database/entities/favorite.entity";
import { Store } from "../../database/entities/store.entity";
import { Product } from "../../database/entities/product.entity";
import { SocialController } from "./social.controller";
import { SocialService } from "./social.service";

@Module({
  imports: [
    DatabaseModule.forFeature([StoreFollower, Favorite, Store, Product]),
  ],
  controllers: [SocialController],
  providers: [SocialService],
  exports: [SocialService],
})
export class SocialModule {}

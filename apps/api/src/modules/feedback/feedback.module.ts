import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { Report } from "../../database/entities/report.entity";
import { Review } from "../../database/entities/review.entity";
import { Store } from "../../database/entities/store.entity";
import { User } from "../../database/entities/user.entity";
import { FeedbackController } from "./feedback.controller";
import { FeedbackService } from "./feedback.service";

@Module({
  imports: [
    DatabaseModule.forFeature([Report, Review, Store, User]),
  ],
  controllers: [FeedbackController],
  providers: [FeedbackService],
  exports: [FeedbackService],
})
export class FeedbackModule {}

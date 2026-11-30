import { Module } from "@nestjs/common";
import { DatabaseModule } from "../../database/database.module";
import { Notification } from "../../database/entities/notification.entity";
import { NotificationsController } from "./notifications.controller";

@Module({
  imports: [DatabaseModule.forFeature([Notification])],
  controllers: [NotificationsController],
})
export class NotificationsModule {}

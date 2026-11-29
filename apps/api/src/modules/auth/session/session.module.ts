import { Module } from "@nestjs/common";
import { ConfigModule } from "@nestjs/config";
import { DatabaseModule } from "../../../database/database.module";
import { UserSession } from "../../../database/entities/user-session.entity";
import { SessionService } from "./session.service";

@Module({
  imports: [ConfigModule, DatabaseModule.forFeature([UserSession])],
  providers: [SessionService],
  exports: [SessionService],
})
export class SessionModule {}

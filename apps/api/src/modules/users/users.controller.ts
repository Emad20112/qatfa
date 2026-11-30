import { Controller, Get, Patch, Body, UseGuards } from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { UsersService } from "./users.service";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import { UpdateProfileDto } from "./dto/update-profile.dto";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";

@ApiTags("Users (المستخدمين)")
@Controller("users")
@UseGuards(AuthGuard("jwt"))
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get("me")
  @ApiOperation({ summary: "جلب الملف الشخصي للمستخدم الحالي" })
  @ApiResponse({ status: 200, description: "بيانات المستخدم" })
  async getProfile(@CurrentUser() user: User) {
    return this.usersService.findById(user.id);
  }

  @Patch("me")
  @ApiOperation({ summary: "تحديث الملف الشخصي للمستخدم" })
  @ApiResponse({ status: 200, description: "تم تحديث الملف الشخصي بنجاح" })
  async updateProfile(
    @CurrentUser() user: User,
    @Body() body: UpdateProfileDto,
  ) {
    const allowed = {
      fullName: body.fullName,
      avatarUrl: body.avatarUrl,
      governorateId: body.governorateId,
      fcmToken: body.fcmToken,
    };
    return this.usersService.updateProfile(user.id, allowed);
  }
}

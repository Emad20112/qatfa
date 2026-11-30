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
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Users (المستخدمين)")
@Controller("users")
@UseGuards(AuthGuard("jwt"))
@ApiBearerAuth()
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get("me")
  @ApiOperation({
    summary: "جلب الملف الشخصي للمستخدم الحالي",
    description: "استعراض بيانات حساب المستخدم الحالي، الدور، المحافظة، ورابط الصورة الشخصية.",
  })
  @ApiResponse({ status: 200, description: "بيانات المستخدم", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
  async getProfile(@CurrentUser() user: User) {
    return this.usersService.findById(user.id);
  }

  @Patch("me")
  @ApiOperation({
    summary: "تحديث الملف الشخصي للمستخدم",
    description: "تعديل الاسم الكامل، الصورة الشخصية، المحافظة الافتراضية، ورمز FCM للإشعارات.",
  })
  @ApiResponse({ status: 200, description: "تم تحديث الملف الشخصي بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "البيانات المدخلة غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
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

import {
  BadRequestException,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ApiBearerAuth, ApiOperation, ApiParam, ApiResponse, ApiTags } from "@nestjs/swagger";
import { SocialService } from "./social.service";
import { CursorQueryDto, FavoritesQueryDto } from "./dto/social.dto";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

/**
 * مسارات المتابعة والمفضلة.
 *
 * ملاحظة تنسيق: المسارات هنا تحت `/me` و`/stores` و`/favorites` لتبقى قريبة من
 * العقود المتفق عليها في الـ roadmap (4.1) دون تغيير مسارات المتاجر القائمة.
 */
@ApiTags("Follow & Favorites (المتابعة والمفضلة)")
@Controller()
@UseGuards(AuthGuard("jwt"))
@ApiBearerAuth()
export class SocialController {
  constructor(private readonly socialService: SocialService) {}

  @Post("stores/:id/follow")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "متابعة أو إلغاء متابعة متجر (Toggle idempotent)",
    description: "زر متابعة واحد يبدّل الحالة. يعيد الحالة النهائية وعدد المتابعين المقروء من قاعدة البيانات.",
  })
  @ApiParam({ name: "id", description: "معرف المتجر UUID" })
  @ApiResponse({ status: 200, description: "{ isFollowing, followersCount }", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 403, description: "لا يمكنك متابعة متجرك", type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: "المتجر غير موجود", type: ApiErrorResponseDto })
  async toggleFollow(
    @CurrentUser() user: User,
    @Param("id", ParseUUIDPipe) storeId: string,
  ) {
    return this.socialService.toggleFollow(user.id, storeId);
  }

  @Get("me/following")
  @ApiOperation({ summary: "قائمة المتاجر التي أتابعها بالترقيم المؤشري" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async listFollowing(@CurrentUser() user: User, @Query() query: CursorQueryDto) {
    return this.socialService.listFollowing(user.id, query);
  }

  @Post("favorites/:targetType/:targetId")
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: "إضافة/إزالة هدف (متجر أو منتج) من المفضلة",
    description: "Toggle idempotent. لا يكشف هوية من أضاف المفضلة للبائع.",
  })
  @ApiParam({ name: "targetType", enum: ["STORE", "PRODUCT"] })
  @ApiParam({ name: "targetId", description: "معرف الهدف UUID" })
  @ApiResponse({ status: 200, description: "{ isFavorite, targetType, targetId }", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "نوع الهدف غير صالح", type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: "الهدف غير موجود", type: ApiErrorResponseDto })
  async toggleFavorite(
    @CurrentUser() user: User,
    @Param("targetType") targetType: string,
    @Param("targetId", ParseUUIDPipe) targetId: string,
  ) {
    if (targetType !== "STORE" && targetType !== "PRODUCT") {
      throw new BadRequestException("نوع الهدف يجب أن يكون STORE أو PRODUCT");
    }
    return this.socialService.toggleFavorite(user.id, targetType, targetId);
  }

  @Get("me/favorites")
  @ApiOperation({ summary: "قائمة المفضلة (متاجر/منتجات) بالترقيم المؤشري" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async listFavorites(
    @CurrentUser() user: User,
    @Query() query: FavoritesQueryDto,
  ) {
    return this.socialService.listFavorites(user.id, query);
  }

  @Delete("me/favorites/:id")
  @ApiOperation({ summary: "حذف عنصر من المفضلة" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 403, description: "غير مصرح بحذف هذا العنصر", type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: "العنصر غير موجود", type: ApiErrorResponseDto })
  async removeFavorite(@CurrentUser() user: User, @Param("id") favoriteId: string) {
    return this.socialService.removeFavorite(user.id, favoriteId);
  }
}

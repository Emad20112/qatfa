import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Headers,
  Param,
  Post,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { ConfigService } from "@nestjs/config";
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiResponse,
  ApiTags,
} from "@nestjs/swagger";
import { UserRole } from "@qatfa/shared-types";
import { CurrentUser } from "../../../common/decorators/current-user.decorator";
import { Public, Roles } from "../../../common/decorators/roles.decorator";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../../common/dto/api-response.dto";
import { RolesGuard } from "../../../common/guards/roles.guard";
import { User } from "../../../database/entities/user.entity";
import {
  CompleteVideoUploadDto,
  CreateVideoUploadSessionDto,
} from "../dto/video-upload.dto";
import { ProductVideosService } from "./product-videos.service";

@ApiTags("Product Videos (فيديوهات المنتجات)")
@Controller("products")
export class ProductVideosController {
  constructor(
    private readonly productVideosService: ProductVideosService,
    private readonly configService: ConfigService,
  ) {}

  @UseGuards(AuthGuard("jwt"))
  @Get("video/policy")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "جلب سياسة وحدود الفيديو الحالية لمتجر البائع",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async getPolicy(@CurrentUser() user: User) {
    return this.productVideosService.getSellerVideoPolicy(user.id);
  }

  @UseGuards(AuthGuard("jwt"))
  @Post(":id/video/upload-session")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "إنشاء جلسة رفع فيديو مباشر إلى Cloudflare R2",
  })
  @ApiParam({ name: "id", description: "معرف المنتج" })
  @ApiResponse({ status: 201, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 403, type: ApiErrorResponseDto })
  async createUploadSession(
    @Param("id") productId: string,
    @CurrentUser() user: User,
    @Body() body: CreateVideoUploadSessionDto,
  ) {
    return this.productVideosService.createUploadSession(
      productId,
      user.id,
      body ?? {},
    );
  }

  @UseGuards(AuthGuard("jwt"))
  @Post(":id/video/complete")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تأكيد اكتمال رفع الفيديو والتحقق الأمني من الملف",
  })
  @ApiParam({ name: "id", description: "معرف المنتج" })
  @ApiResponse({ status: 201, type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, type: ApiErrorResponseDto })
  async completeUpload(
    @Param("id") productId: string,
    @CurrentUser() user: User,
    @Body() body: CompleteVideoUploadDto,
  ) {
    return this.productVideosService.completeUpload(productId, user.id, body);
  }

  @UseGuards(AuthGuard("jwt"))
  @Delete(":id/video")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "حذف فيديو المنتج من قاعدة البيانات وCloudflare R2",
  })
  @ApiParam({ name: "id", description: "معرف المنتج" })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async deleteVideo(
    @Param("id") productId: string,
    @CurrentUser() user: User,
  ) {
    return this.productVideosService.deleteProductVideo(productId, user.id);
  }

  @Public()
  @Post("videos/cleanup-orphans")
  @ApiOperation({
    summary: "تنظيف جلسات الرفع المنتهية والملفات اليتيمة (Cron / Admin)",
  })
  async cleanupOrphans(
    @Headers("x-cron-secret") cronSecret: string | undefined,
    @Query("limit") limit?: string,
  ) {
    const expected = this.configService.get<string>("VIDEO_CRON_SECRET");
    if (!expected || cronSecret !== expected) {
      throw new ForbiddenException("مفتاح التنظيف غير صالح");
    }
    const parsedLimit = limit ? Number(limit) : 100;
    return this.productVideosService.cleanupExpiredOrphanUploads(parsedLimit);
  }

  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN)
  @Post("admin/videos/cleanup-orphans")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تنظيف جلسات الرفع المنتهية عبر الإدارة",
  })
  async adminCleanupOrphans(@Query("limit") limit?: string) {
    const parsedLimit = limit ? Number(limit) : 100;
    return this.productVideosService.cleanupExpiredOrphanUploads(parsedLimit);
  }
}

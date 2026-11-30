import { Controller, Get, Post, Body, UseGuards } from "@nestjs/common";
import { StorageService } from "./storage.service";
import { Public } from "../../common/decorators/roles.decorator";
import { AuthGuard } from "@nestjs/passport";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { PresignUploadDto } from "./dto/presign-upload.dto";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Storage (Cloudflare R2 والتخزين السحابي)")
@Controller("storage")
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Public()
  @Get("status")
  @ApiOperation({
    summary: "التحقق من حالة اتصال التخزين السحابي Cloudflare R2",
    description: "فحص جاهزية الـ Bucket والاتصال بخدمات التخزين لتأكيد إمكانية رفع وتحميل الوسائط.",
  })
  @ApiResponse({ status: 200, description: "حالة الاتصال والـ Bucket", type: StandardSuccessResponseDto })
  getStatus() {
    return this.storageService.getStorageStatus();
  }

  @Post("presign-upload")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth()
  @ApiOperation({
    summary: "توليد رابط رفع مباشر موقع لـ Cloudflare R2 بدون وسيط",
    description: "توليد Presigned S3 PUT URL للرفع المباشر من الهاتف أو لوحة التحكم إلى Cloudflare R2 لتخفيف الحمل عن السيرفر.",
  })
  @ApiResponse({ status: 201, description: "رابط الرفع المباشر والمفتاح السحابي", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "بيانات الملف أو المجلد غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
  async presignUpload(@Body() body: PresignUploadDto) {
    return this.storageService.createPresignedUploadUrl(
      body.filename || "image.webp",
      body.contentType || "image/webp",
      body.folder || "products",
    );
  }
}

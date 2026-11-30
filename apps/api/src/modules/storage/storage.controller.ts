import { Controller, Get, Post, Body, UseGuards } from "@nestjs/common";
import { StorageService } from "./storage.service";
import { Public } from "../../common/decorators/roles.decorator";
import { AuthGuard } from "@nestjs/passport";
import { ApiTags, ApiOperation, ApiBearerAuth, ApiResponse } from "@nestjs/swagger";
import { PresignUploadDto } from "./dto/presign-upload.dto";

@ApiTags("Storage (Cloudflare R2 والتخزين السحابي)")
@Controller("storage")
export class StorageController {
  constructor(private readonly storageService: StorageService) {}

  @Public()
  @Get("status")
  @ApiOperation({
    summary: "التحقق من حالة اتصال التخزين السحابي Cloudflare R2",
  })
  @ApiResponse({ status: 200, description: "حالة الاتصال والـ Bucket" })
  getStatus() {
    return this.storageService.getStorageStatus();
  }

  @Post("presign-upload")
  @UseGuards(AuthGuard("jwt"))
  @ApiBearerAuth()
  @ApiOperation({
    summary: "توليد رابط رفع مباشر موقع لـ Cloudflare R2 بدون وسيط",
  })
  @ApiResponse({ status: 201, description: "رابط الرفع المباشر والمفتاح السحابي" })
  async presignUpload(@Body() body: PresignUploadDto) {
    return this.storageService.createPresignedUploadUrl(
      body.filename || "image.webp",
      body.contentType || "image/webp",
      body.folder || "products",
    );
  }
}

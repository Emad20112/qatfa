import {
  Controller,
  Get,
  Post,
  Patch,
  Body,
  Param,
  Query,
  UseGuards,
} from "@nestjs/common";
import { AuthGuard } from "@nestjs/passport";
import { StoresService } from "./stores.service";
import { Public } from "../../common/decorators/roles.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import {
  CreateStoreDto,
  StoreQueryDto,
  ToggleStoreStatusDto,
  UpdateStoreDto,
} from "./dto/store.dto";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
} from "@nestjs/swagger";

@ApiTags("Stores (المتاجر والمفارش)")
@Controller("stores")
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Public()
  @Get()
  @ApiOperation({ summary: "استعراض قائمة المتاجر النشطة والمفارش المفتوحة" })
  @ApiResponse({ status: 200, description: "قائمة المتاجر مع الترقيم" })
  async getStores(@Query() query: StoreQueryDto) {
    return this.storesService.findAll(query);
  }

  @Public()
  @Get(":idOrSlug")
  @ApiOperation({ summary: "جلب تفاصيل متجر محدد وعروضه اليومية النشطة" })
  @ApiResponse({ status: 200, description: "تفاصيل المتجر مع عروض اليوم" })
  @ApiResponse({ status: 404, description: "المتجر غير موجود" })
  async getStoreDetail(@Param("idOrSlug") idOrSlug: string) {
    return this.storesService.findBySlugOrId(idOrSlug);
  }

  @UseGuards(AuthGuard("jwt"))
  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: "إنشاء متجر جديد للمقاوتي وترقية الحساب إلى SELLER" })
  @ApiResponse({ status: 201, description: "تم إنشاء المتجر بنجاح" })
  @ApiResponse({ status: 409, description: "المستخدم يمتلك متجراً بالفعل" })
  async createStore(
    @CurrentUser() user: User,
    @Body() body: CreateStoreDto,
  ) {
    return this.storesService.createStore(user.id, body);
  }

  @UseGuards(AuthGuard("jwt"))
  @Patch("my-store")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تعديل بيانات المتجر أو المفرش الخاص بالمقاوتي" })
  @ApiResponse({ status: 200, description: "تم تحديث بيانات المتجر بنجاح" })
  async updateMyStore(
    @CurrentUser() user: User,
    @Body() body: UpdateStoreDto,
  ) {
    return this.storesService.updateMyStore(user.id, body);
  }

  @UseGuards(AuthGuard("jwt"))
  @Patch("my-store/toggle-status")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تبديل حالة فتح وإغلاق المفرش اليوم (Master Toggle)" })
  @ApiResponse({ status: 200, description: "تم تغيير حالة المتجر" })
  async toggleStatus(
    @CurrentUser() user: User,
    @Body() body: ToggleStoreStatusDto,
  ) {
    return this.storesService.toggleOpenStatus(user.id, body.isOpen);
  }
}

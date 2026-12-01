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
import { SaveStoreLocationDto } from "./dto/save-store-location.dto";
import { Public } from "../../common/decorators/roles.decorator";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import {
  CreateStoreDto,
  StoreProductsQueryDto,
  StoreQueryDto,
  ToggleStoreStatusDto,
  UpdateStoreDto,
} from "./dto/store.dto";
import {
  ApiTags,
  ApiOperation,
  ApiResponse,
  ApiBearerAuth,
  ApiParam,
} from "@nestjs/swagger";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Stores (المتاجر والمفارش)")
@Controller("stores")
export class StoresController {
  constructor(private readonly storesService: StoresService) {}

  @Public()
  @Get()
  @ApiOperation({
    summary: "استعراض قائمة المتاجر النشطة والمفارش المفتوحة",
    description: "استرجاع قائمة مفارش المقاوته المفتوحة اليوم مع تفاصيل السوق ومعلومات الموقع والتقييم.",
  })
  @ApiResponse({ status: 200, description: "قائمة المتاجر مع الترقيم", type: StandardSuccessResponseDto })
  async getStores(@Query() query: StoreQueryDto) {
    return this.storesService.findAll(query);
  }

  @Public()
  @Get(":idOrSlug/products")
  @ApiOperation({
    summary: "جلب منتجات متجر محدد بترقيم مؤشري (Cursor)",
    description: "قائمة منتجات المتجر مع الترقيم المؤشري وفلترة النشط فقط افتراضياً. تستخدمها شاشة الملف الشخصي للمتجر.",
  })
  @ApiParam({ name: "idOrSlug", description: "معرف المتجر UUID أو الرابط Slug" })
  @ApiResponse({ status: 200, description: "قائمة منتجات المتجر مع مؤشر Cursor", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 404, description: "المتجر غير موجود", type: ApiErrorResponseDto })
  async getStoreProducts(
    @Param("idOrSlug") idOrSlug: string,
    @Query() query: StoreProductsQueryDto,
  ) {
    return this.storesService.findStoreProducts(idOrSlug, query);
  }

  @Public()
  @Get(":idOrSlug")
  @ApiOperation({
    summary: "جلب تفاصيل متجر محدد وعروضه اليومية النشطة",
    description: "استعراض صفحة المفرش/المتجر ببياناتها الكاملة، التقييمات، وعروض القات المتوفرة للبيع الآن.",
  })
  @ApiParam({ name: "idOrSlug", description: "معرف المتجر UUID أو الرابط الدائم Slug", example: "al-hashishi-market" })
  @ApiResponse({ status: 200, description: "تفاصيل المتجر مع عروض اليوم", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 404, description: "المتجر غير موجود", type: ApiErrorResponseDto })
  async getStoreDetail(@Param("idOrSlug") idOrSlug: string) {
    return this.storesService.findBySlugOrId(idOrSlug);
  }

  @UseGuards(AuthGuard("jwt"))
  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary: "إنشاء متجر جديد للمقاوتي وترقية الحساب إلى SELLER",
    description: "تسجيل مفرش جديد باسم التاجر وربطه بالسوق والمديرية مع تفعيل الصلاحية كبائع معتمد.",
  })
  @ApiResponse({ status: 201, description: "تم إنشاء المتجر بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "بيانات إنشاء المتجر غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  @ApiResponse({ status: 409, description: "المستخدم يمتلك متجراً بالفعل", type: ApiErrorResponseDto })
  async createStore(
    @CurrentUser() user: User,
    @Body() body: CreateStoreDto,
  ) {
    return this.storesService.createStore(user.id, body);
  }

  @UseGuards(AuthGuard("jwt"))
  @Patch("my-store")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تعديل بيانات المتجر أو المفرش الخاص بالمقاوتي",
    description: "تحديث أرقام الهاتف، النبذة التعريفية، موقع المفرش في السوق، وصورة الواجهة.",
  })
  @ApiResponse({ status: 200, description: "تم تحديث بيانات المتجر بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "بيانات التحديث غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: "المتجر غير موجود", type: ApiErrorResponseDto })
  async updateMyStore(
    @CurrentUser() user: User,
    @Body() body: UpdateStoreDto,
  ) {
    return this.storesService.updateMyStore(user.id, body);
  }

  @UseGuards(AuthGuard("jwt"))
  @Post("me/location")
  async saveMyLocation(
    @CurrentUser() user: User,
    @Body() dto: SaveStoreLocationDto,
  ) {
    return this.storesService.saveMyLocation(user.id, dto);
  }

  @UseGuards(AuthGuard("jwt"))
  @Patch("my-store/toggle-status")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تبديل حالة فتح وإغلاق المفرش اليوم (Master Toggle)",
    description: "زر التحكم الفوري للمقاوتي لفتح المفرش في السوق أو إغلاقه عند انتهاء مبيعات اليوم.",
  })
  @ApiResponse({ status: 200, description: "تم تغيير حالة المتجر", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "قيمة الحالة غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق", type: ApiErrorResponseDto })
  async toggleStatus(
    @CurrentUser() user: User,
    @Body() body: ToggleStoreStatusDto,
  ) {
    return this.storesService.toggleOpenStatus(user.id, body.isOpen);
  }
}

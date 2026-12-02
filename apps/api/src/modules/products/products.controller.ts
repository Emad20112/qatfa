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
import { ProductsService } from "./products.service";
import { OffersService } from "../offers/offers.service";
import { Public, Roles } from "../../common/decorators/roles.decorator";
import { RolesGuard } from "../../common/guards/roles.guard";
import { UserRole } from "@qatfa/shared-types";
import { CurrentUser } from "../../common/decorators/current-user.decorator";
import { User } from "../../database/entities/user.entity";
import { SearchProductsDto } from "./dto/search-products.dto";
import { CreateProductDto } from "./dto/create-product.dto";
import { FeedQueryDto, UpdateStockDto } from "./dto/products-query.dto";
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

@ApiTags("Products (القطفات والمنتجات)")
@Controller("products")
export class ProductsController {
  constructor(
    private readonly productsService: ProductsService,
    private readonly offersService: OffersService,
  ) {}

  /**
   * استعراض موجز قطفات اليوم النشطة بالترقيم المؤشري (Keyset Cursor)
   */
  @Public()
  @Get("feed")
  @ApiOperation({
    summary: "استعراض موجز عروض قطفات اليوم النشطة بالترقيم المؤشري",
    description: "جلب العروض النشطة للمفارش المفتوحة اليوم مع دعم الترقيم بالمؤشر Keysets لتسريع التصفح وتوفير البيانات.",
  })
  @ApiResponse({
    status: 200,
    description: "قائمة العروض النشطة مع مؤشر Cursor",
    type: StandardSuccessResponseDto,
  })
  async getFeed(@Query() query: FeedQueryDto) {
    return this.productsService.getFeed({
      marketId: query.marketId,
      cursor: query.cursor,
      limit: query.limit,
    });
  }

  /**
   * دعم مسار بديل متوافق مع api_endpoints في تطبيقات الجوال
   */
  @Public()
  @Get("daily-drops")
  @ApiOperation({
    summary: "مسار بديل لعروض قطفات اليوم النشطة لتطبيقات الجوال",
    description: "نقطة نهاية مطابقة لـ daily-drops في تطبيق فلاتر.",
  })
  @ApiResponse({ status: 200, type: StandardSuccessResponseDto })
  async getDailyDrops(@Query() query: FeedQueryDto) {
    return this.getFeed(query);
  }

  /**
   * محرك البحث الموحد والبحث العكسي بالميزانية والفلترة متعددة المستويات
   */
  @Public()
  @Get("search")
  @ApiOperation({
    summary: "محرك البحث الموحد والبحث العكسي بالميزانية والموقع",
    description: "البحث عن أنواع القات والأسواق، مع دعم خوارزمية البحث العكسي بميزانية المشتري وتحديد نسبة التسامح المالي.",
  })
  @ApiResponse({ status: 200, description: "نتائج البحث ومطابقة الميزانية", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "معايير البحث غير صالحة", type: ApiErrorResponseDto })
  async search(@Query() dto: SearchProductsDto) {
    return this.productsService.searchProducts(dto);
  }

  /**
   * جلب تفاصيل قطفة محددة بالمعرف
   */
  @Public()
  @Get(":id")
  @ApiOperation({
    summary: "جلب تفاصيل قطفة محددة بمعرفها الفريد",
    description: "استعراض تفاصيل العرض الكاملة، صور القطفة، المفرش والتاجر، التقييمات، وأرقام التواصل المباشر.",
  })
  @ApiParam({ name: "id", description: "معرف القطفة الفريد", example: "prod-1001" })
  @ApiResponse({ status: 200, description: "بيانات تفاصيل القطفة والمفرش", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 404, description: "القطفة غير موجودة", type: ApiErrorResponseDto })
  async getDetail(@Param("id") id: string) {
    return this.productsService.findById(id);
  }

  /**
   * نشر قطفة جديدة (يتطلب حساب مقاوتي مسجل)
   */
  @UseGuards(AuthGuard("jwt"))
  @Post()
  @ApiBearerAuth()
  @ApiOperation({
    summary: "نشر عرض قطفة جديدة من قبل المقاوتي",
    description: "إضافة عرض قطفة طازجة جديد لليوم، مع تحديد نوع القات وجودته وسعره ومصدره والصور الميدانية.",
  })
  @ApiResponse({ status: 201, description: "تم نشر القطفة بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "بيانات الإدخال غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
  async createProduct(
    @CurrentUser() user: User,
    @Body() body: CreateProductDto,
  ) {
    return this.productsService.createProduct(user.id, body);
  }

  /**
   * الجدول الإداري للمنتجات المصنفة حسب حالة العرض (نشط/قيد المراجعة/بلا عرض).
   * محمي بأدوار الإدارة، ويُستخدم في صفحة إدارة العروض للاختيار من المنتجات.
   */
  @UseGuards(AuthGuard("jwt"), RolesGuard)
  @Roles(UserRole.ADMIN, UserRole.MODERATOR)
  @Get("admin/list")
  @ApiBearerAuth()
  @ApiOperation({ summary: "قائمة المنتجات الإدارية مع حالة العرض" })
  async listAdminProducts(@Query("search") search?: string) {
    return this.productsService.listForAdmin(search, this.offersService);
  }

  /**
   * تحديث حالة توفر المنتج والمخزون
   */
  @UseGuards(AuthGuard("jwt"))
  @Patch(":id/stock")
  @ApiBearerAuth()
  @ApiOperation({
    summary: "تحديث حالة توفر المخزون للمنتج (متوفر / قارب على النفاد / نفد)",
    description: "تغيير حالة توفر القطفة فورياً لإعلام المشترين عند نفاد الكمية في المفرش.",
  })
  @ApiParam({ name: "id", description: "معرف القطفة", example: "prod-1001" })
  @ApiResponse({ status: 200, description: "تم تحديث حالة المخزون بنجاح", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 400, description: "حالة المخزون المدخلة غير صالحة", type: ApiErrorResponseDto })
  @ApiResponse({ status: 401, description: "غير مصادق عليه", type: ApiErrorResponseDto })
  @ApiResponse({ status: 404, description: "المنتج غير موجود", type: ApiErrorResponseDto })
  async updateStock(
    @Param("id") id: string,
    @CurrentUser() user: User,
    @Body() body: UpdateStockDto,
  ) {
    return this.productsService.updateStock(id, user.id, body.stockStatus);
  }
}

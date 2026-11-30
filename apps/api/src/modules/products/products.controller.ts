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
import { Public } from "../../common/decorators/roles.decorator";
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
} from "@nestjs/swagger";

@ApiTags("Products (القطفات والمنتجات)")
@Controller("products")
export class ProductsController {
  constructor(private readonly productsService: ProductsService) {}

  /**
   * استعراض موجز قطفات اليوم النشطة بالترقيم المؤشري (Keyset Cursor)
   */
  @Public()
  @Get("feed")
  @ApiOperation({ summary: "استعراض موجز عروض قطفات اليوم النشطة بالترقيم المؤشري" })
  @ApiResponse({ status: 200, description: "قائمة العروض النشطة مع مؤشر Cursor" })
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
  @ApiOperation({ summary: "مسار بديل لعروض قطفات اليوم النشطة لتطبيقات الجوال" })
  @ApiResponse({ status: 200, description: "قائمة عروض القطفات اليومية" })
  async getDailyDrops(@Query() query: FeedQueryDto) {
    return this.getFeed(query);
  }

  /**
   * محرك البحث الموحد والبحث العكسي بالميزانية والفلترة متعددة المستويات
   */
  @Public()
  @Get("search")
  @ApiOperation({ summary: "محرك البحث الموحد والبحث العكسي بالميزانية والموقع" })
  @ApiResponse({ status: 200, description: "نتائج البحث ومطابقة الميزانية" })
  async search(@Query() dto: SearchProductsDto) {
    return this.productsService.searchProducts(dto);
  }

  /**
   * جلب تفاصيل قطفة محددة بالمعرف
   */
  @Public()
  @Get(":id")
  @ApiOperation({ summary: "جلب تفاصيل قطفة محددة بمعرفها الفريد" })
  @ApiResponse({ status: 200, description: "بيانات تفاصيل القطفة والمفرش" })
  @ApiResponse({ status: 404, description: "القطفة غير موجودة" })
  async getDetail(@Param("id") id: string) {
    return this.productsService.findById(id);
  }

  /**
   * نشر قطفة جديدة (يتطلب حساب مقاوتي مسجل)
   */
  @UseGuards(AuthGuard("jwt"))
  @Post()
  @ApiBearerAuth()
  @ApiOperation({ summary: "نشر عرض قطفة جديدة من قبل المقاوتي" })
  @ApiResponse({ status: 201, description: "تم نشر القطفة بنجاح" })
  async createProduct(
    @CurrentUser() user: User,
    @Body() body: CreateProductDto,
  ) {
    return this.productsService.createProduct(user.id, body);
  }

  /**
   * تحديث حالة توفر المنتج والمخزون
   */
  @UseGuards(AuthGuard("jwt"))
  @Patch(":id/stock")
  @ApiBearerAuth()
  @ApiOperation({ summary: "تحديث حالة توفر المخزون للمنتج (متوفر / قارب على النفاد / نفد)" })
  @ApiResponse({ status: 200, description: "تم تحديث حالة المخزون بنجاح" })
  async updateStock(
    @Param("id") id: string,
    @CurrentUser() user: User,
    @Body() body: UpdateStockDto,
  ) {
    return this.productsService.updateStock(id, user.id, body.stockStatus);
  }
}

import { Controller, Get, Param, ParseIntPipe } from "@nestjs/common";
import { GeoService } from "./geo.service";
import { Public } from "../../common/decorators/roles.decorator";
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from "@nestjs/swagger";
import {
  ApiErrorResponseDto,
  StandardSuccessResponseDto,
} from "../../common/dto/api-response.dto";

@ApiTags("Geo & Locations (الجغرافيا والأسواق)")
@Controller("geo")
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Public()
  @Get("tree")
  @ApiOperation({
    summary: "جلب الشجرة الجغرافية الشاملة (محافظات، مديريات، أسواق)",
    description: "استعراض الهيكل الإداري والجغرافي الكامل لليمن والأسواق التابعة لكل مديرية مع العملات المعتمدة.",
  })
  @ApiResponse({ status: 200, description: "الشجرة الهرمية للتقسيمات الجغرافية والأسواق", type: StandardSuccessResponseDto })
  async getTree() {
    return this.geoService.getTree();
  }

  @Public()
  @Get("markets/:id/map")
  @ApiOperation({
    summary: "جلب خريطة تفاعلية للمفارش والمتاجر داخل سوق محدد",
    description: "جلب إحداثيات المفارش وتوزيعها المكاني داخل السوق الشعبي لعرضها على خريطة الموبايل.",
  })
  @ApiParam({ name: "id", type: Number, description: "معرف السوق", example: 1 })
  @ApiResponse({ status: 200, description: "خريطة السوق ومواقعه الجغرافية", type: StandardSuccessResponseDto })
  @ApiResponse({ status: 404, description: "السوق غير موجود", type: ApiErrorResponseDto })
  async getMarketMap(@Param("id", ParseIntPipe) id: number) {
    return this.geoService.getMarketMap(id);
  }
}

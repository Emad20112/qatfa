import { Controller, Get, Param, ParseIntPipe } from "@nestjs/common";
import { GeoService } from "./geo.service";
import { Public } from "../../common/decorators/roles.decorator";
import { ApiTags, ApiOperation, ApiResponse, ApiParam } from "@nestjs/swagger";

@ApiTags("Geo & Locations (الجغرافيا والأسواق)")
@Controller("geo")
export class GeoController {
  constructor(private readonly geoService: GeoService) {}

  @Public()
  @Get("tree")
  @ApiOperation({ summary: "جلب الشجرة الجغرافية الشاملة (محافظات، مديريات، أسواق)" })
  @ApiResponse({ status: 200, description: "الشجرة الهرمية للتقسيمات الجغرافية والأسواق" })
  async getTree() {
    return this.geoService.getTree();
  }

  @Public()
  @Get("markets/:id/map")
  @ApiOperation({ summary: "جلب خريطة تفاعلية للمفارش والمتاجر داخل سوق محدد" })
  @ApiParam({ name: "id", type: Number, description: "معرف السوق" })
  @ApiResponse({ status: 200, description: "خريطة السوق ومواقعه الجغرافية" })
  async getMarketMap(@Param("id", ParseIntPipe) id: number) {
    return this.geoService.getMarketMap(id);
  }
}

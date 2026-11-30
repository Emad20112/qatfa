import { Injectable, NotFoundException } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import type { GeoBoundaryPoint, MarketMapResponse, MarketMapStallDto } from "@qatfa/shared-types";
import { Governorate } from "../../database/entities/governorate.entity";
import { Market } from "../../database/entities/market.entity";
import { RedisService } from "../../common/redis/redis.service";

const MARKET_MAP_CACHE_TTL_SECONDS = 180; // 3 دقائق TTL وفق الخطة المعمارية

@Injectable()
export class GeoService {
  constructor(
    @InjectRepository(Governorate)
    private readonly govRepository: Repository<Governorate>,
    @InjectRepository(Market)
    private readonly marketRepository: Repository<Market>,
    private readonly redisService: RedisService,
  ) {}

  async getTree() {
    return this.govRepository.find({
      where: { isActive: true },
      relations: ["districts", "districts.markets"],
    });
  }

  private buildDefaultPolygon(lat: number, lng: number): GeoBoundaryPoint[] {
    return [
      [Number((lng - 0.0018).toFixed(6)), Number((lat + 0.0013).toFixed(6))],
      [Number((lng + 0.0018).toFixed(6)), Number((lat + 0.0012).toFixed(6))],
      [Number((lng + 0.0019).toFixed(6)), Number((lat - 0.0013).toFixed(6))],
      [Number((lng - 0.0019).toFixed(6)), Number((lat - 0.0012).toFixed(6))],
      [Number((lng - 0.0018).toFixed(6)), Number((lat + 0.0013).toFixed(6))],
    ];
  }

  private parseBoundaryPolygon(raw: string | null | undefined, lat: number, lng: number): GeoBoundaryPoint[] {
    if (raw) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length >= 3) {
          return parsed as GeoBoundaryPoint[];
        }
      } catch {
        // تجاهل التنسيق غير الصالح واستخدام المضلع الافتراضي
      }
    }
    return this.buildDefaultPolygon(lat, lng);
  }

  async getMarketMap(marketId: number): Promise<MarketMapResponse> {
    const cacheKey = `market:${marketId}:map`;
    const cached = await this.redisService.getWithTtl<MarketMapResponse>(cacheKey);
    if (cached) {
      return cached;
    }

    const market = await this.marketRepository.findOne({
      where: { id: marketId, isActive: true },
      relations: ["stores", "stores.products"],
    });

    if (!market) {
      throw new NotFoundException("السوق المطلوب غير موجود أو غير نشط");
    }

    const centerLatitude = Number(market.centerLatitude ?? 15.3524);
    const centerLongitude = Number(market.centerLongitude ?? 44.2155);

    const stalls: MarketMapStallDto[] = (market.stores || [])
      .filter((s) => s.latitude != null && s.longitude != null)
      .map((store) => {
        const activeDrop = (store.products || []).find((p) => p.isActive);
        return {
          id: store.id,
          sellerName: store.storeName,
          stallNumber: store.stallNumber || "-",
          stallLandmark: store.stallLandmark || "داخل نطاق السوق",
          marketId: market.id,
          dropTitle: activeDrop?.title,
          price: activeDrop ? Number(activeDrop.price) : undefined,
          unit: activeDrop?.priceUnit,
          phoneCall: store.phoneCall,
          phoneWhatsapp: store.phoneWhatsapp,
          averageRating: Number(store.averageRating ?? 5.0),
          isVerifiedBadge: Boolean(store.isVerifiedBadge),
          isOpenNow: Boolean(store.isOpenNow),
          isAvailable: Boolean(store.isOpenNow && activeDrop && activeDrop.stockStatus === "AVAILABLE"),
          latitude: Number(store.latitude),
          longitude: Number(store.longitude),
          primaryImage: Array.isArray(activeDrop?.images) ? activeDrop?.images[0] : store.logoUrl,
        };
      });

    const payload: MarketMapResponse = {
      market: {
        id: market.id,
        nameAr: market.nameAr,
        nameEn: market.nameEn,
        centerLatitude,
        centerLongitude,
        boundaryPolygon: this.parseBoundaryPolygon(market.boundaryPolygon, centerLatitude, centerLongitude),
      },
      stalls,
      generatedAt: new Date().toISOString(),
    };

    await this.redisService.setWithTtl(cacheKey, payload, MARKET_MAP_CACHE_TTL_SECONDS);
    return payload;
  }
}

import { Injectable, Logger } from "@nestjs/common";
import { InjectRepository } from "@nestjs/typeorm";
import { Repository } from "typeorm";
import { Product } from "../../database/entities/product.entity";
import { ProductView } from "../../database/entities/product-view.entity";
import { LeadClick } from "../../database/entities/lead-click.entity";
import { Store } from "../../database/entities/store.entity";
import { computeIpHash, computeViewerKey } from "./viewer-key.util";

export interface ViewContext {
  userId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
}

/**
 * تتبّع مشاهدات المنتج (fire-and-forget) وتسجيل نقرات التواصل في lead_clicks.
 *
 * قواعد الأداء والسلامة:
 *  - dedupe يومي لكل (منتج، زائر) بقيد uq_view_day + كتابة ON CONFLICT DO NOTHING.
 *  - لا نرمي استثناءً إذا فشل التتبع (لا نعطّل عرض المنتج).
 *  - لا هويات: viewer_key وip_hash بصمات فقط.
 */
@Injectable()
export class ProductEventsService {
  private readonly logger = new Logger(ProductEventsService.name);

  constructor(
    @InjectRepository(ProductView)
    private readonly viewRepository: Repository<ProductView>,
    @InjectRepository(Product)
    private readonly productRepository: Repository<Product>,
    @InjectRepository(LeadClick)
    private readonly leadRepository: Repository<LeadClick>,
    @InjectRepository(Store)
    private readonly storeRepository: Repository<Store>,
  ) {}

  /**
   * يسجّل مشاهدة إن لم تكن مسجّلة لنفس الزائر/اليوم.
   * يعيد { counted } — counted=false عند التكرار أو عند منتج غير موجود.
   */
  async recordView(
    productId: string,
    context: ViewContext,
  ): Promise<{ counted: boolean }> {
    const secret = process.env.VIEW_HASH_SECRET ?? process.env.JWT_SECRET;
    const viewerKey = computeViewerKey({ ...context, secret });

    const product = await this.productRepository.findOne({
      where: { id: productId },
      select: ["id", "storeId"],
    });
    if (!product) return { counted: false };

    const today = new Date().toISOString().slice(0, 10);
    try {
      // ON CONFLICT DO NOTHING: إعادة الزيارة لا تُنشئ صفاً ولا تزيد العدّاد.
      const result = await this.viewRepository
        .createQueryBuilder()
        .insert()
        .values({
          productId: product.id,
          storeId: product.storeId,
          viewerKey,
          viewedOn: today,
        })
        .orIgnore()
        .execute();

      const inserted = (result?.identifiers?.length ?? 0) > 0;
      return { counted: inserted };
    } catch (error: any) {
      // فشل اختياري: التتبع لا يُفشل الطلب الأساسي.
      this.logger.debug(
        `تعذّر تسجيل مشاهدة المنتج: ${error?.message ?? error}`,
      );
      return { counted: false };
    }
  }

  /** تسجيل نقر واتساب/اتصال — يفشل بصمت كي لا يعطّل فتح الرابط. */
  async recordLead(input: {
    storeId: string;
    productId?: string | null;
    userId?: string | null;
    clickType: "CALL" | "WHATSAPP";
    ip?: string | null;
  }): Promise<{ recorded: boolean }> {
    try {
      const store = await this.storeRepository.findOne({
        where: { id: input.storeId },
        select: ["id"],
      });
      if (!store) return { recorded: false };

      if (input.productId) {
        const product = await this.productRepository.findOne({
          where: { id: input.productId, storeId: input.storeId },
          select: ["id"],
        });
        if (!product) return { recorded: false };
      }

      await this.leadRepository.save(
        this.leadRepository.create({
          storeId: input.storeId,
          productId: input.productId ?? null,
          userId: input.userId ?? null,
          clickType: input.clickType,
          ipHash: computeIpHash(
            input.ip,
            process.env.VIEW_HASH_SECRET ?? process.env.JWT_SECRET,
          ),
        }),
      );
      return { recorded: true };
    } catch (error: any) {
      this.logger.debug(`تعذّر تسجيل النقر: ${error?.message ?? error}`);
      return { recorded: false };
    }
  }
}

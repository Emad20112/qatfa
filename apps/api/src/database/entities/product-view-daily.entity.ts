import { Entity, PrimaryColumn, Column } from "typeorm";

/**
 * تجميع يومي لمشاهدات المنتج — مصدر لوحة البائع (7/30 يوماً) بقراءة O(1).
 * مفتاح مركّب (store_id, product_id, day)؛ يُحدّث عبر Trigger فقط.
 */
@Entity("product_view_daily")
export class ProductViewDaily {
  @PrimaryColumn({ name: "store_id", type: "uuid" })
  storeId: string;

  @PrimaryColumn({ name: "product_id", type: "uuid" })
  productId: string;

  @PrimaryColumn({ name: "day", type: "date" })
  day: string;

  @Column({ type: "int", default: 0 })
  views: number;
}

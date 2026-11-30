import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
} from "typeorm";
import { Product } from "./product.entity";

/**
 * مشاهدة منتج — بمعرّف مجهول (hash) ومُستبعدة التكرار يومياً لكل (منتج، زائر).
 *
 * يُكتب عليها `INSERT ... ON CONFLICT DO NOTHING`، وعند نجاح الإدخال فقط يزيد
 * عدّاد `product_view_daily` عبر Trigger. الزيارة المكرّرة لا تُنشئ صفاً.
 */
@Entity("product_views")
@Unique("uq_view_day", ["productId", "viewerKey", "viewedOn"])
@Index("idx_views_store_day", ["storeId", "viewedOn"])
export class ProductView {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id: string;

  @Column({ name: "product_id", type: "uuid" })
  productId: string;

  @ManyToOne(() => Product, { onDelete: "CASCADE" })
  @JoinColumn({ name: "product_id" })
  product: Product;

  @Column({ name: "store_id", type: "uuid" })
  storeId: string;

  /** hash(userId) أو hash(ip + user-agent) — لا يُخزَّن أي معرّف خام */
  @Column({ name: "viewer_key", type: "varchar", length: 64 })
  viewerKey: string;

  @Column({ name: "viewed_on", type: "date", default: () => "CURRENT_DATE" })
  viewedOn: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

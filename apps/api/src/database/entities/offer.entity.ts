import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  UpdateDateColumn,
} from "typeorm";
import { Product } from "./product.entity";
import { Store } from "./store.entity";
import { User } from "./user.entity";

export type OfferTargetType = "EXISTING_PRODUCT" | "NEW_PRODUCT";
export type OfferType = "VIP" | "STANDARD";
export type OfferStatus =
  | "PENDING"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "EXPIRED";

@Entity("offers")
@Index("idx_offers_store_submitted", ["storeId", "submittedAt"])
@Index("idx_offers_status_submitted", ["status", "submittedAt"])
@Index("idx_offers_type_expiry", ["offerType", "status", "expiresAt"])
@Check("ck_offers_target_type", `"target_type" IN ('EXISTING_PRODUCT','NEW_PRODUCT')`)
@Check("ck_offers_type", `"offer_type" IN ('VIP','STANDARD')`)
@Check(
  "ck_offers_status",
  `"status" IN ('PENDING','APPROVED','REJECTED','CANCELLED','EXPIRED')`,
)
@Check("ck_offers_prices", `"offer_price" > 0 AND "original_price" > 0`)
@Check(
  "ck_offers_discount",
  `"offer_price" < "original_price"`,
)
@Check(
  "ck_offers_target_reference",
  `("target_type" = 'EXISTING_PRODUCT' AND "new_product_data" IS NULL) OR ("target_type" = 'NEW_PRODUCT' AND "product_id" IS NULL AND "new_product_data" IS NOT NULL)`,
)
export class Offer {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "store_id", type: "uuid" })
  storeId: string;

  @ManyToOne(() => Store, { onDelete: "CASCADE" })
  @JoinColumn({ name: "store_id" })
  store: Store;

  @Column({ name: "submitted_by", type: "uuid" })
  submittedBy: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "submitted_by" })
  submitter: User;

  @Column({ name: "target_type", type: "varchar", length: 24 })
  targetType: OfferTargetType;

  @Column({ name: "product_id", type: "uuid", nullable: true })
  productId: string | null;

  @ManyToOne(() => Product, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "product_id" })
  product: Product | null;

  @Column({ name: "new_product_data", type: "jsonb", nullable: true })
  newProductData: Record<string, unknown> | null;

  @Column({ name: "created_product_id", type: "uuid", nullable: true })
  createdProductId: string | null;

  @ManyToOne(() => Product, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "created_product_id" })
  createdProduct: Product | null;

  @Column({ name: "offer_type", type: "varchar", length: 10 })
  offerType: OfferType;

  @Column({ name: "offer_text", type: "varchar", length: 500 })
  offerText: string;

  @Column({ name: "original_price", type: "numeric", precision: 12, scale: 2 })
  originalPrice: number;

  @Column({ name: "offer_price", type: "numeric", precision: 12, scale: 2 })
  offerPrice: number;

  @Column({ type: "varchar", length: 20 })
  currency: string;

  @Column({ name: "price_unit", type: "varchar", length: 50 })
  priceUnit: string;

  @Column({ type: "text", array: true, default: "{}" })
  images: string[];

  @Column({ type: "varchar", length: 12, default: "PENDING" })
  status: OfferStatus;

  @Column({ name: "reviewed_by", type: "uuid", nullable: true })
  reviewedBy: string | null;

  @Column({ name: "reviewed_at", type: "timestamptz", nullable: true })
  reviewedAt: Date | null;

  @Column({ name: "admin_notes", type: "varchar", length: 500, nullable: true })
  adminNotes: string | null;

  @Column({ name: "starts_at", type: "timestamptz", nullable: true })
  startsAt: Date | null;

  @Column({ name: "expires_at", type: "timestamptz", nullable: true })
  expiresAt: Date | null;

  @CreateDateColumn({ name: "submitted_at", type: "timestamptz" })
  submittedAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}
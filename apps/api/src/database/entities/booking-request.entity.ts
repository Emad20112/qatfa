import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
  Unique,
  Check,
} from "typeorm";
import { User } from "./user.entity";
import { Store } from "./store.entity";
import { Product } from "./product.entity";

export type BookingContactPref = "APP" | "WHATSAPP" | "SMS";

/**
 * حالات طلب الحجز — الحالات الحقيقية فقط.
 * لا يوجد «مكتمل» ولا «قيد المراجعة»: المنصة لا تعرف نتيجة التواصل.
 */
export type BookingRequestStatus = "SENT" | "SEEN" | "EXPIRED" | "WITHDRAWN";

export const BOOKING_CONTACT_PREFS: readonly BookingContactPref[] = [
  "APP",
  "WHATSAPP",
  "SMS",
];

export const BOOKING_REQUEST_STATUSES: readonly BookingRequestStatus[] = [
  "SENT",
  "SEEN",
  "EXPIRED",
  "WITHDRAWN",
];

/**
 * طلب حجز — نيّة موثّقة تُرسل للبائع. ليست حجزاً مالياً، ولا كمية، ولا خصم مخزون.
 *
 * الحقول النصية/السعرية لقطة (snapshot) وقت الطلب، لأن المنتج قد يتغير أو يُحذف.
 * `product_id` يبقى ON DELETE SET NULL حتى لا يُحذف الطلب مع المنتج.
 *
 * لا حقل `quantity` في هذا الكيان بشكل مقصود وحصري.
 */
@Entity("booking_requests")
@Index("idx_br_buyer", ["buyerId", "createdAt"])
@Index("idx_br_store", ["storeId", "status", "createdAt"])
@Unique("uq_br_reference_code", ["referenceCode"])
@Check("ck_br_contact_pref", `"contact_pref" IN ('APP','WHATSAPP','SMS')`)
@Check("ck_br_status", `"status" IN ('SENT','SEEN','EXPIRED','WITHDRAWN')`)
@Check("ck_br_agreed_price", `"agreed_price" >= 0`)
export class BookingRequest {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  /** QTF-YYYY-XXXXXX — عشوائي، غير مشتق من معرف المنتج */
  @Column({ name: "reference_code", type: "varchar", length: 24 })
  referenceCode: string;

  @Column({ name: "buyer_id", type: "uuid" })
  buyerId: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "buyer_id" })
  buyer: User;

  @Column({ name: "store_id", type: "uuid" })
  storeId: string;

  @ManyToOne(() => Store, { onDelete: "CASCADE" })
  @JoinColumn({ name: "store_id" })
  store: Store;

  @Column({ name: "product_id", type: "uuid", nullable: true })
  productId: string | null;

  @ManyToOne(() => Product, { onDelete: "SET NULL", nullable: true })
  @JoinColumn({ name: "product_id" })
  product: Product | null;

  @Column({ name: "offer_id", type: "uuid", nullable: true })
  offerId: string | null;

  // ── لقطة المنتج وقت الطلب ──
  @Column({ name: "product_title", type: "varchar", length: 150 })
  productTitle: string;

  @Column({ name: "qat_type", type: "varchar", length: 60 })
  qatType: string;

  @Column({ name: "quality_grade", type: "varchar", length: 50 })
  qualityGrade: string;

  @Column({ name: "price_unit", type: "varchar", length: 50 })
  priceUnit: string;

  @Column({ name: "agreed_price", type: "numeric", precision: 12, scale: 2 })
  agreedPrice: number;

  @Column({ name: "currency", type: "varchar", length: 20, nullable: true })
  currency: string | null;

  // ── تفاصيل الطلب ──
  @Column({ type: "varchar", length: 300, nullable: true })
  note: string | null;

  @Column({
    name: "contact_pref",
    type: "varchar",
    length: 10,
    default: "APP",
  })
  contactPref: BookingContactPref;

  @Column({ type: "varchar", length: 12, default: "SENT" })
  status: BookingRequestStatus;

  @Column({ name: "seen_at", type: "timestamptz", nullable: true })
  seenAt: Date | null;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt: Date;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}

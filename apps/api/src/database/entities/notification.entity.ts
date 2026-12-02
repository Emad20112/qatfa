import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import { User } from "./user.entity";

export type NotificationType =
  | "NEW_BOOKING_REQUEST"
  | "REQUEST_SEEN"
  | "NEW_FOLLOWER"
  | "NEW_REVIEW"
  | "SELLER_OFFER"
  | "OFFER_APPROVED"
  | "OFFER_REJECTED";

/**
 * إشعار داخل التطبيق. يُنشأ في الخادم فقط، وداخل نفس معاملة العملية المُنشئة
 * (مثلاً: لا طلب حجز بلا إشعار).
 */
@Entity("notifications")
@Index("idx_notif_user_unread", ["userId", "isRead", "createdAt"])
export class Notification {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id: string;

  @Column({ name: "user_id", type: "uuid" })
  userId: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: User;

  @Column({ type: "varchar", length: 32 })
  type: NotificationType;

  @Column({ type: "varchar", length: 120 })
  title: string;

  @Column({ type: "varchar", length: 500 })
  body: string;

  /** { storeId, bookingId, deepLink } */
  @Column({ type: "jsonb", nullable: true })
  data: Record<string, unknown> | null;

  @Column({ name: "is_read", type: "boolean", default: false })
  isRead: boolean;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

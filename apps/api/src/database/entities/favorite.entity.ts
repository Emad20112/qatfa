import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  ManyToOne,
  JoinColumn,
  Unique,
  Index,
  Check,
} from "typeorm";
import { User } from "./user.entity";

export type FavoriteTargetType = "STORE" | "PRODUCT";

/**
 * المفضلة: متجر أو منتج.
 *
 * `target_id` متعدد الأشكال (Polymorphic) بلا مفتاح أجنبي — التحقق من وجود
 * الهدف مسؤولية طبقة الخدمة. لا يتم كشف هوية من أضاف للمفضلة لأي بائع.
 */
@Entity("favorites")
@Unique("uq_favorite", ["userId", "targetType", "targetId"])
@Index("idx_fav_target", ["targetType", "targetId"])
@Index("idx_fav_user", ["userId", "createdAt"])
@Check("ck_favorites_target_type", `"target_type" IN ('STORE','PRODUCT')`)
export class Favorite {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id: string;

  @Column({ name: "user_id", type: "uuid" })
  userId: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: User;

  @Column({ name: "target_type", type: "varchar", length: 10 })
  targetType: FavoriteTargetType;

  @Column({ name: "target_id", type: "uuid" })
  targetId: string;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

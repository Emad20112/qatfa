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
import { User } from "./user.entity";
import { Store } from "./store.entity";

/**
 * متابعة مستخدم لمتجر.
 *
 * قاعدة صارمة: `stores.followers_count` يُدار عبر Trigger في قاعدة البيانات
 * فقط (`fn_sync_followers_count`). لا كود تطبيقي يكتب هذا العدّاد مباشرة.
 */
@Entity("store_followers")
@Unique("uq_follow_user_store", ["userId", "storeId"])
@Index("idx_follow_user", ["userId", "createdAt"])
@Index("idx_follow_store", ["storeId", "createdAt"])
export class StoreFollower {
  @PrimaryGeneratedColumn("increment", { type: "bigint" })
  id: string;

  @Column({ name: "user_id", type: "uuid" })
  userId: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user: User;

  @Column({ name: "store_id", type: "uuid" })
  storeId: string;

  @ManyToOne(() => Store, { onDelete: "CASCADE" })
  @JoinColumn({ name: "store_id" })
  store: Store;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;
}

import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  Index,
  ManyToOne,
  JoinColumn,
} from "typeorm";
import { User } from "./user.entity";

export type SessionPlatform = "mobile" | "admin";
export type SessionScope = "user" | "admin";

export type SessionRevokeReason =
  | "LOGOUT"
  | "LOGOUT_ALL"
  | "REUSE_DETECTED"
  | "PASSWORD_RESET"
  | "ADMIN_REVOKE"
  | "IDLE_TIMEOUT"
  | "EXPIRED"
  | "ACCOUNT_DISABLED";

/**
 * جلسة مصادقة مرتبطة بجهاز واحد (Refresh Token Family).
 * لا يُخزَّن الرمز الخام إطلاقاً، فقط HMAC-SHA256 للسر مع Pepper من البيئة.
 */
@Entity("user_sessions")
@Index("idx_user_sessions_user_revoked", ["userId", "revokedAt"])
@Index("idx_user_sessions_expires", ["absoluteExpiresAt"])
export class UserSession {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "user_id", type: "uuid" })
  userId: string;

  @ManyToOne(() => User, { onDelete: "CASCADE" })
  @JoinColumn({ name: "user_id" })
  user?: User;

  @Column({ type: "varchar", length: 16, default: "mobile" })
  platform: SessionPlatform;

  @Column({ type: "varchar", length: 32, default: "user" })
  scope: SessionScope;

  @Column({ name: "device_id", type: "varchar", length: 128, nullable: true })
  deviceId: string | null;

  @Column({ name: "device_name", type: "varchar", length: 128, nullable: true })
  deviceName: string | null;

  /** تجزئة HMAC للسر الحالي — لا يُعاد استخدامها بعد التدوير */
  @Index("uq_user_sessions_token_hash", { unique: true })
  @Column({ name: "refresh_token_hash", type: "varchar", length: 64 })
  refreshTokenHash: string;

  /** تجزئة السر السابق — تُستخدم فقط لكشف إعادة الاستخدام */
  @Column({
    name: "previous_token_hash",
    type: "varchar",
    length: 64,
    nullable: true,
  })
  previousTokenHash: string | null;

  /** جذر العائلة؛ يساوي id الجلسة، ويُبطَل بالكامل عند كشف إعادة الاستخدام */
  @Column({ name: "token_family_id", type: "uuid" })
  tokenFamilyId: string;

  @Column({ name: "family_version", type: "int", default: 1 })
  familyVersion: number;

  /** تجزئة IP (للتشخيص فقط) — لا يُخزَّن العنوان الخام */
  @Column({ name: "ip_hash", type: "varchar", length: 64, nullable: true })
  ipHash: string | null;

  @Column({ name: "user_agent", type: "varchar", length: 300, nullable: true })
  userAgent: string | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @Column({ name: "last_used_at", type: "timestamptz", nullable: true })
  lastUsedAt: Date | null;

  @Column({ name: "rotated_at", type: "timestamptz", nullable: true })
  rotatedAt: Date | null;

  /** انتهاء الخمول: يُمَدَّد مع كل تدوير ناجح */
  @Column({ name: "idle_expires_at", type: "timestamptz" })
  idleExpiresAt: Date;

  /** انتهاء مطلق ثابت من لحظة الإنشاء */
  @Column({ name: "absolute_expires_at", type: "timestamptz" })
  absoluteExpiresAt: Date;

  @Column({ name: "revoked_at", type: "timestamptz", nullable: true })
  revokedAt: Date | null;

  @Column({
    name: "revoke_reason",
    type: "varchar",
    length: 40,
    nullable: true,
  })
  revokeReason: SessionRevokeReason | null;

  @Column({ name: "compromised_at", type: "timestamptz", nullable: true })
  compromisedAt: Date | null;
}

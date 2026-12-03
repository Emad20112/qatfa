import {
  Entity,
  PrimaryGeneratedColumn,
  Column,
  CreateDateColumn,
  UpdateDateColumn,
  ManyToOne,
  JoinColumn,
  Index,
} from "typeorm";
import type { ProductMediaStatus, ProductMediaType } from "@qatfa/shared-types";
import { Product } from "./product.entity";
import { Store } from "./store.entity";

@Entity("product_media")
@Index(["productId", "status"])
@Index(["status", "expiresAt"])
export class ProductMedia {
  @PrimaryGeneratedColumn("uuid")
  id: string;

  @Column({ name: "product_id", type: "uuid" })
  productId: string;

  @ManyToOne(() => Product, { onDelete: "CASCADE" })
  @JoinColumn({ name: "product_id" })
  product: Product;

  @Column({ name: "store_id", type: "uuid" })
  storeId: string;

  @ManyToOne(() => Store, { onDelete: "CASCADE" })
  @JoinColumn({ name: "store_id" })
  store: Store;

  @Column({
    name: "media_type",
    type: "varchar",
    length: 16,
    default: "VIDEO",
  })
  mediaType: ProductMediaType;

  @Column({ name: "storage_key", type: "varchar", length: 500 })
  storageKey: string;

  @Column({
    name: "thumbnail_key",
    type: "varchar",
    length: 500,
    nullable: true,
  })
  thumbnailKey: string | null;

  @Column({ name: "duration_ms", type: "int", nullable: true })
  durationMs: number | null;

  @Column({ name: "max_duration_seconds", type: "int" })
  maxDurationSeconds: number;

  @Column({ name: "max_file_size_bytes", type: "int" })
  maxFileSizeBytes: number;

  @Column({ name: "size_bytes", type: "int", nullable: true })
  sizeBytes: number | null;

  @Column({
    name: "mime_type",
    type: "varchar",
    length: 100,
    default: "video/mp4",
  })
  mimeType: string;

  @Column({ type: "int", nullable: true })
  width: number | null;

  @Column({ type: "int", nullable: true })
  height: number | null;

  @Column({
    type: "varchar",
    length: 24,
    default: "PENDING_UPLOAD",
  })
  status: ProductMediaStatus;

  @Column({
    name: "failure_reason",
    type: "varchar",
    length: 500,
    nullable: true,
  })
  failureReason: string | null;

  @Column({ name: "expires_at", type: "timestamptz" })
  expiresAt: Date;

  @Column({ name: "completed_at", type: "timestamptz", nullable: true })
  completedAt: Date | null;

  @CreateDateColumn({ name: "created_at", type: "timestamptz" })
  createdAt: Date;

  @UpdateDateColumn({ name: "updated_at", type: "timestamptz" })
  updatedAt: Date;
}

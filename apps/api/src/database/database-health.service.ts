/**
 * DatabaseHealthService — فحوصات الجاهزية.
 *
 * التمييز المطلوب:
 *  - Liveness (هل العملية تعمل؟) — لا يعتمد على قاعدة البيانات.
 *  - Readiness (هل نستطيع استقبال الطلبات؟) — يعتمد على اتصال PostgreSQL
 *    وعلى اكتمال الـ Migrations.
 *
 * فشل قاعدة البيانات لا يجب أن يُعرض كأن التطبيق جاهز.
 */
import { Injectable, Optional } from "@nestjs/common";
import { DataSource } from "typeorm";
import { DatabaseInitializerService } from "./database-initializer.service";

export interface ReadinessResult {
  ready: boolean;
  database: "up" | "down";
  migrations: "complete" | "pending" | "unknown";
  pendingMigrations: string[];
  latencyMs: number | null;
}

@Injectable()
export class DatabaseHealthService {
  constructor(
    @Optional() private readonly dataSource: DataSource | null,
    private readonly initializer: DatabaseInitializerService,
  ) {}

  liveness(): { status: "UP"; timestamp: string; uptime: number } {
    return {
      status: "UP",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    };
  }

  async checkDatabase(): Promise<{ up: boolean; latencyMs: number | null }> {
    if (!this.dataSource || !this.dataSource.isInitialized) {
      return { up: false, latencyMs: null };
    }
    const started = Date.now();
    try {
      await this.dataSource.query("SELECT 1");
      return { up: true, latencyMs: Date.now() - started };
    } catch {
      return { up: false, latencyMs: null };
    }
  }

  async readiness(): Promise<ReadinessResult> {
    const db = await this.checkDatabase();
    const status = this.initializer.getStatus();
    const pending = status?.pendingMigrations ?? [];

    return {
      ready: db.up && pending.length === 0,
      database: db.up ? "up" : "down",
      migrations:
        pending.length === 0 ? (db.up ? "complete" : "unknown") : "pending",
      pendingMigrations: pending,
      latencyMs: db.latencyMs,
    };
  }
}

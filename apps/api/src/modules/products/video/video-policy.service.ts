import { Injectable } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import type { VideoPlanTier } from "@qatfa/shared-types";

export interface VideoPlanLimits {
  plan: VideoPlanTier;
  maxDurationSeconds: number;
  maxFileSizeBytes: number;
  sessionTtlSeconds: number;
  thumbnailMaxSizeBytes: number;
}

@Injectable()
export class VideoPolicyService {
  constructor(private readonly configService: ConfigService) {}

  getLimitsForPlan(plan: VideoPlanTier | string | null | undefined): VideoPlanLimits {
    const normalizedPlan: VideoPlanTier = plan === "PAID" ? "PAID" : "FREE";

    const freeDuration = this.readPositiveInt("VIDEO_FREE_MAX_DURATION_SECONDS", 10);
    const freeSize = this.readPositiveInt("VIDEO_FREE_MAX_SIZE_BYTES", 4 * 1024 * 1024);
    const paidDuration = this.readPositiveInt("VIDEO_PAID_MAX_DURATION_SECONDS", 30);
    const paidSize = this.readPositiveInt("VIDEO_PAID_MAX_SIZE_BYTES", 8 * 1024 * 1024);
    const sessionTtlSeconds = this.readPositiveInt("VIDEO_UPLOAD_SESSION_TTL_SECONDS", 300);
    const thumbnailMaxSizeBytes = this.readPositiveInt("VIDEO_THUMBNAIL_MAX_SIZE_BYTES", 512 * 1024);

    if (normalizedPlan === "PAID") {
      return {
        plan: "PAID",
        maxDurationSeconds: paidDuration,
        maxFileSizeBytes: paidSize,
        sessionTtlSeconds,
        thumbnailMaxSizeBytes,
      };
    }

    return {
      plan: "FREE",
      maxDurationSeconds: freeDuration,
      maxFileSizeBytes: freeSize,
      sessionTtlSeconds,
      thumbnailMaxSizeBytes,
    };
  }

  private readPositiveInt(key: string, fallback: number): number {
    const raw = this.configService.get<string | number>(key);
    if (raw === undefined || raw === null || raw === "") {
      return fallback;
    }
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  }
}

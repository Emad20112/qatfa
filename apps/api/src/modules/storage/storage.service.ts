import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import {
  S3Client,
  PutObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "crypto";

export interface PresignedUploadResponse {
  uploadUrl: string;
  publicUrl: string;
  key: string;
  expiresInSeconds: number;
}

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private s3Client: S3Client | null = null;
  private readonly bucketName: string;
  private readonly publicBaseUrl: string;
  private readonly isConfigured: boolean;

  constructor(private readonly configService: ConfigService) {
    const accountId = this.configService.get<string>("R2_ACCOUNT_ID");
    const accessKeyId = this.configService.get<string>("R2_ACCESS_KEY_ID");
    const secretAccessKey = this.configService.get<string>(
      "R2_SECRET_ACCESS_KEY",
    );
    this.bucketName = this.configService.get<string>(
      "R2_BUCKET_NAME",
      "qatfa-media",
    );
    this.publicBaseUrl = this.configService
      .get<string>("R2_PUBLIC_URL", "https://cdn.qatfa.ye")
      .replace(/\/$/, "");

    if (accountId && accessKeyId && secretAccessKey) {
      try {
        const endpoint = `https://${accountId}.r2.cloudflarestorage.com`;
        this.s3Client = new S3Client({
          region: "auto",
          endpoint,
          credentials: {
            accessKeyId,
            secretAccessKey,
          },
        });
        this.isConfigured = true;
        this.logger.log(
          `☁️ Cloudflare R2 Storage Service initialized for bucket: ${this.bucketName}`,
        );
      } catch (err: any) {
        this.logger.warn(
          `⚠️ Failed to initialize Cloudflare R2 S3Client: ${err.message}`,
        );
        this.isConfigured = false;
      }
    } else {
      this.isConfigured = false;
      this.logger.warn(
        "⚠️ Cloudflare R2 credentials not fully set — storage running in mock fallback mode",
      );
    }
  }

  /**
   * توليد رابط رفع موقع (Presigned PUT URL)
   * يتيح للموبايل أو لوحة التحكم رفع الصورة مباشرة إلى R2 دون استهلاك موارد الخادم
   */
  async createPresignedUploadUrl(
    filename: string,
    contentType: string = "image/webp",
    folder: "products" | "stores" | "avatars" | "documents" = "products",
    expiresInSeconds: number = 300,
  ): Promise<PresignedUploadResponse> {
    const cleanExt = filename.includes(".")
      ? filename.split(".").pop()?.toLowerCase() || "webp"
      : "webp";
    const fileId = randomUUID();
    const key = `${folder}/${fileId}.${cleanExt}`;
    const publicUrl = `${this.publicBaseUrl}/${key}`;

    if (!this.isConfigured || !this.s3Client) {
      this.logger.log(`[Storage Mock] Generated presigned URL for key: ${key}`);
      return {
        uploadUrl: `${this.publicBaseUrl}/mock-upload/${key}`,
        publicUrl,
        key,
        expiresInSeconds,
      };
    }

    try {
      const command = new PutObjectCommand({
        Bucket: this.bucketName,
        Key: key,
        ContentType: contentType,
      });

      const uploadUrl = await getSignedUrl(this.s3Client, command, {
        expiresIn: expiresInSeconds,
      });

      return {
        uploadUrl,
        publicUrl,
        key,
        expiresInSeconds,
      };
    } catch (err: any) {
      this.logger.error(`Failed to generate presigned URL: ${err.message}`);
      return {
        uploadUrl: `${this.publicBaseUrl}/mock-upload/${key}`,
        publicUrl,
        key,
        expiresInSeconds,
      };
    }
  }

  getStorageStatus() {
    return {
      provider: "Cloudflare R2",
      isConfigured: this.isConfigured,
      bucket: this.bucketName,
      publicBaseUrl: this.publicBaseUrl,
    };
  }

  isR2Configured(): boolean {
    return this.isConfigured && this.s3Client !== null;
  }

  /**
   * بناء رابط المشاهدة العام عبر نطاق CDN المخصص (R2_PUBLIC_URL)
   * مع تجنب ربط منطق المنتجات مباشرة بنطاق R2 الداخلي.
   */
  buildPublicUrl(key: string): string {
    const normalizedKey = key.replace(/^\/+/, "");
    return `${this.publicBaseUrl}/${normalizedKey}`;
  }

  /**
   * توليد رابط رفع مباشر (Presigned PUT URL) لمفتاح كائن محدد يتحكم به الخادم.
   */
  async createPresignedPutUrlForKey(options: {
    key: string;
    contentType: string;
    expiresInSeconds?: number;
    cacheControl?: string;
  }): Promise<PresignedUploadResponse> {
    const expiresInSeconds = options.expiresInSeconds ?? 300;
    const key = options.key.replace(/^\/+/, "");
    const publicUrl = this.buildPublicUrl(key);

    if (!this.isConfigured || !this.s3Client) {
      this.logger.log(`[Storage Mock] Generated presigned URL for key: ${key}`);
      return {
        uploadUrl: `${this.publicBaseUrl}/mock-upload/${key}`,
        publicUrl,
        key,
        expiresInSeconds,
      };
    }

    const command = new PutObjectCommand({
      Bucket: this.bucketName,
      Key: key,
      ContentType: options.contentType,
      ...(options.cacheControl ? { CacheControl: options.cacheControl } : {}),
    });

    const uploadUrl = await getSignedUrl(this.s3Client, command, {
      expiresIn: expiresInSeconds,
    });

    return {
      uploadUrl,
      publicUrl,
      key,
      expiresInSeconds,
    };
  }

  /**
   * فحص وجود الملف وبياناته الوصفية في R2 عبر HeadObject.
   */
  async headObject(key: string): Promise<{
    exists: boolean;
    contentLength?: number;
    contentType?: string;
    etag?: string;
  }> {
    if (!this.isConfigured || !this.s3Client) {
      return { exists: false };
    }

    try {
      const response = await this.s3Client.send(
        new HeadObjectCommand({
          Bucket: this.bucketName,
          Key: key.replace(/^\/+/, ""),
        }),
      );
      return {
        exists: true,
        contentLength:
          typeof response.ContentLength === "number"
            ? response.ContentLength
            : undefined,
        contentType: response.ContentType,
        etag: response.ETag,
      };
    } catch (err: any) {
      const statusCode = err?.$metadata?.httpStatusCode;
      if (
        statusCode === 404 ||
        err?.name === "NotFound" ||
        err?.name === "NoSuchKey"
      ) {
        return { exists: false };
      }
      throw err;
    }
  }

  /**
   * قراءة نطاق بايتات محدد من كائن R2 (HTTP Range) للتحقق من ترويسات MP4 دون تنزيل كامل.
   */
  async getObjectRange(
    key: string,
    startByte: number,
    endByteInclusive: number,
  ): Promise<Buffer> {
    if (!this.isConfigured || !this.s3Client) {
      throw new Error("R2 storage is not configured");
    }

    const response = await this.s3Client.send(
      new GetObjectCommand({
        Bucket: this.bucketName,
        Key: key.replace(/^\/+/, ""),
        Range: `bytes=${Math.max(0, startByte)}-${Math.max(0, endByteInclusive)}`,
      }),
    );

    if (!response.Body) {
      return Buffer.alloc(0);
    }

    const chunks: Buffer[] = [];
    for await (const chunk of response.Body as AsyncIterable<Uint8Array>) {
      chunks.push(Buffer.from(chunk));
    }
    return Buffer.concat(chunks);
  }

  /**
   * حذف كائن من R2 (Idempotent: لا يفشل إذا كان غير موجود).
   */
  async deleteObject(key: string): Promise<void> {
    if (!this.isConfigured || !this.s3Client) {
      this.logger.log(`[Storage Mock] Deleted key: ${key}`);
      return;
    }

    await this.s3Client.send(
      new DeleteObjectCommand({
        Bucket: this.bucketName,
        Key: key.replace(/^\/+/, ""),
      }),
    );
  }
}

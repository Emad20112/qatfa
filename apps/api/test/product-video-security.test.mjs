import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");

function makeBox(type, payload) {
  const size = 8 + payload.length;
  const buf = Buffer.alloc(size);
  buf.writeUInt32BE(size, 0);
  buf.write(type, 4, 4, "ascii");
  payload.copy(buf, 8);
  return buf;
}

function buildSyntheticMp4({
  brand = "isom",
  mvhdTimescale = 1000,
  mvhdDuration = 10000,
  trackTimescale = 1000,
  trackDuration = 10000,
  codec = "avc1",
  width = 720,
  height = 1280,
} = {}) {
  const ftypPayload = Buffer.alloc(8);
  ftypPayload.write(brand, 0, 4, "ascii");
  ftypPayload.writeUInt32BE(512, 4);
  const ftyp = makeBox("ftyp", ftypPayload);

  // mvhd v0
  const mvhdPayload = Buffer.alloc(100);
  mvhdPayload.writeUInt8(0, 0);
  mvhdPayload.writeUInt32BE(mvhdTimescale, 12);
  mvhdPayload.writeUInt32BE(mvhdDuration, 16);
  const mvhd = makeBox("mvhd", mvhdPayload);

  // tkhd v0
  const tkhdPayload = Buffer.alloc(84);
  tkhdPayload.writeUInt8(0, 0);
  tkhdPayload.writeUInt16BE(width, 76);
  tkhdPayload.writeUInt16BE(height, 80);
  const tkhd = makeBox("tkhd", tkhdPayload);

  // hdlr
  const hdlrPayload = Buffer.alloc(24);
  hdlrPayload.write("vide", 8, 4, "ascii");
  const hdlr = makeBox("hdlr", hdlrPayload);

  // mdhd v0
  const mdhdPayload = Buffer.alloc(24);
  mdhdPayload.writeUInt8(0, 0);
  mdhdPayload.writeUInt32BE(trackTimescale, 12);
  mdhdPayload.writeUInt32BE(trackDuration, 16);
  const mdhd = makeBox("mdhd", mdhdPayload);

  // stsd
  const stsdPayload = Buffer.alloc(24);
  stsdPayload.writeUInt32BE(1, 4); // entry_count = 1
  stsdPayload.writeUInt32BE(16, 8);
  stsdPayload.write(codec, 12, 4, "ascii");
  const stsd = makeBox("stsd", stsdPayload);
  const stbl = makeBox("stbl", stsd);
  const minf = makeBox("minf", stbl);
  const mdia = makeBox("mdia", Buffer.concat([mdhd, hdlr, minf]));
  const trak = makeBox("trak", Buffer.concat([tkhd, mdia]));

  const moov = makeBox("moov", Buffer.concat([mvhd, trak]));
  const mdat = makeBox("mdat", Buffer.from("fake-video-frames"));

  return Buffer.concat([ftyp, moov, mdat]);
}

async function loadModules() {
  const dist = path.join(apiRoot, "dist-smoke");
  const [{ inspectMp4Buffer }, { VideoPolicyService }, { ProductVideosService }] =
    await Promise.all([
      import(pathToFileURL(path.join(dist, "modules/products/video/mp4-inspector.util.js")).href),
      import(pathToFileURL(path.join(dist, "modules/products/video/video-policy.service.js")).href),
      import(pathToFileURL(path.join(dist, "modules/products/video/product-videos.service.js")).href),
    ]);
  return { inspectMp4Buffer, VideoPolicyService, ProductVideosService };
}

function createHarness() {
  const products = new Map([
    ["prod-1", { id: "prod-1", storeId: "store-free" }],
    ["prod-2", { id: "prod-2", storeId: "store-paid" }],
  ]);
  const stores = new Map([
    ["store-free", { id: "store-free", userId: "user-free", subscriptionPlan: "FREE", marketId: 1 }],
    ["store-paid", { id: "store-paid", userId: "user-paid", subscriptionPlan: "PAID", marketId: 1 }],
  ]);
  const mediaMap = new Map();
  const r2Objects = new Map();
  const deletedKeys = [];

  const mediaRepository = {
    create: (data) => ({ ...data }),
    save: async (entity) => {
      const copy = { ...entity };
      mediaMap.set(copy.id, copy);
      return copy;
    },
    findOne: async ({ where }) => {
      if (where?.id) return mediaMap.get(where.id) ? { ...mediaMap.get(where.id) } : null;
      return null;
    },
    find: async ({ where }) => {
      const results = [];
      for (const item of mediaMap.values()) {
        if (where.productId && item.productId !== where.productId) continue;
        if (where.mediaType && item.mediaType !== where.mediaType) continue;
        if (where.status) {
          if (typeof where.status === "string" && item.status !== where.status) continue;
          if (where.status._type === "in" && !where.status._value.includes(item.status)) continue;
        }
        if (where.expiresAt && where.expiresAt._type === "lessThan") {
          if (!(item.expiresAt < where.expiresAt._value)) continue;
        }
        results.push({ ...item });
      }
      return results;
    },
    update: async ({ id }, patch) => {
      const existing = mediaMap.get(id);
      if (existing) mediaMap.set(id, { ...existing, ...patch });
    },
    delete: async (criteria) => {
      if (criteria?.id) {
        if (typeof criteria.id === "string") {
          mediaMap.delete(criteria.id);
        } else if (criteria.id._type === "in") {
          for (const id of criteria.id._value) mediaMap.delete(id);
        }
      }
    },
  };

  const productRepository = {
    findOne: async ({ where }) => products.get(where.id) ?? null,
  };

  const storeRepository = {
    findOne: async ({ where }) => {
      for (const s of stores.values()) {
        if (s.userId === where.userId) return s;
      }
      return null;
    },
  };

  const dataSource = {
    transaction: async (fn) =>
      fn({
        getRepository: () => mediaRepository,
      }),
  };

  const storageService = {
    buildPublicUrl: (key) => `https://media.qatfa.com/${key}`,
    createPresignedPutUrlForKey: async ({ key, expiresInSeconds }) => ({
      uploadUrl: `https://r2.mock/put/${key}`,
      publicUrl: `https://media.qatfa.com/${key}`,
      key,
      expiresInSeconds,
    }),
    headObject: async (key) => {
      const obj = r2Objects.get(key);
      if (!obj) return { exists: false };
      return { exists: true, contentLength: obj.length, contentType: "video/mp4" };
    },
    getObjectRange: async (key, start, end) => {
      const obj = r2Objects.get(key);
      if (!obj) throw new Error("NoSuchKey");
      return obj.subarray(start, end + 1);
    },
    deleteObject: async (key) => {
      deletedKeys.push(key);
      r2Objects.delete(key);
    },
  };

  const redisService = {
    del: async () => {},
    invalidateStore: async () => {},
    invalidateMarket: async () => {},
  };

  return {
    mediaMap,
    r2Objects,
    deletedKeys,
    mediaRepository,
    productRepository,
    storeRepository,
    dataSource,
    storageService,
    redisService,
  };
}

test("inspectMp4Buffer parses valid H.264 MP4 and detects forged mvhd duration", async () => {
  const { inspectMp4Buffer } = await loadModules();
  const valid = buildSyntheticMp4({ mvhdDuration: 9500, trackDuration: 9500, width: 720, height: 1280 });
  const res = inspectMp4Buffer(valid);
  assert.equal(res.isValidMp4, true);
  assert.equal(res.durationMs, 9500);
  assert.equal(res.videoCodec, "avc1");
  assert.equal(res.width, 720);
  assert.equal(res.height, 1280);

  // Forged mvhd says 5s, actual video track says 25s -> must return 25000ms
  const forged = buildSyntheticMp4({ mvhdDuration: 5000, trackDuration: 25000 });
  const forgedRes = inspectMp4Buffer(forged);
  assert.equal(forgedRes.durationMs, 25000);

  // Fake .mp4 (not an MP4 container)
  assert.throws(() => inspectMp4Buffer(Buffer.from("GIF89a fake video data")), /MP4/);
});

test("ProductVideosService enforces ownership, plan limits, validation, replacement, deletion, and idempotency", async () => {
  const { VideoPolicyService, ProductVideosService } = await loadModules();
  const h = createHarness();
  const policyService = new VideoPolicyService({ get: () => undefined });
  const service = new ProductVideosService(
    h.mediaRepository,
    h.productRepository,
    h.storeRepository,
    h.dataSource,
    h.storageService,
    policyService,
    h.redisService,
  );

  // 1. Non-owner cannot create upload session
  await assert.rejects(
    () => service.createUploadSession("prod-1", "user-paid", {}),
    /غير مصرح/,
  );

  // 2. Free plan gets 10s / 4MB
  const freeSession = await service.createUploadSession("prod-1", "user-free", {});
  assert.equal(freeSession.plan, "FREE");
  assert.equal(freeSession.maxDurationSeconds, 10);
  assert.equal(freeSession.maxFileSizeBytes, 4 * 1024 * 1024);

  // 3. Paid plan gets 30s / 8MB
  const paidSession = await service.createUploadSession("prod-2", "user-paid", {});
  assert.equal(paidSession.plan, "PAID");
  assert.equal(paidSession.maxDurationSeconds, 30);
  assert.equal(paidSession.maxFileSizeBytes, 8 * 1024 * 1024);

  // 4. Free user uploads 15s MP4 -> rejected and cleaned up from R2
  h.r2Objects.set(freeSession.videoKey, buildSyntheticMp4({ mvhdDuration: 15000, trackDuration: 15000 }));
  await assert.rejects(
    () => service.completeUpload("prod-1", "user-free", { uploadId: freeSession.uploadId }),
    /تتجاوز الحد المسموح/,
  );
  assert.equal(h.mediaMap.get(freeSession.uploadId).status, "FAILED");
  assert.equal(h.r2Objects.has(freeSession.videoKey), false);

  // 5. Free user uploads fake MP4 -> rejected
  const freeSession2 = await service.createUploadSession("prod-1", "user-free", {});
  h.r2Objects.set(freeSession2.videoKey, Buffer.from("NOT_AN_MP4_FILE_CONTENTS"));
  await assert.rejects(
    () => service.completeUpload("prod-1", "user-free", { uploadId: freeSession2.uploadId }),
    /MP4/,
  );

  // 6. Free user uploads valid 9s MP4 without thumbnail -> succeeds (thumbnailUrl: null) and is idempotent
  const freeSession3 = await service.createUploadSession("prod-1", "user-free", {});
  h.r2Objects.set(freeSession3.videoKey, buildSyntheticMp4({ mvhdDuration: 9000, trackDuration: 9000 }));
  const completed1 = await service.completeUpload("prod-1", "user-free", {
    uploadId: freeSession3.uploadId,
    hasThumbnail: true,
  });
  assert.equal(completed1.durationMs, 9000);
  assert.equal(completed1.thumbnailUrl, null);
  assert.ok(completed1.url.startsWith("https://media.qatfa.com/"));

  // Idempotent second call
  const completed2 = await service.completeUpload("prod-1", "user-free", {
    uploadId: freeSession3.uploadId,
  });
  assert.deepEqual(completed2, completed1);

  // 7. Replacement: new upload replaces old READY video and deletes old R2 key
  const replaceSession = await service.createUploadSession("prod-1", "user-free", {});
  h.r2Objects.set(replaceSession.videoKey, buildSyntheticMp4({ mvhdDuration: 8000, trackDuration: 8000 }));
  h.r2Objects.set(replaceSession.thumbnailKey, Buffer.from("jpeg-bytes"));
  const replaced = await service.completeUpload("prod-1", "user-free", {
    uploadId: replaceSession.uploadId,
  });
  assert.equal(replaced.id, replaceSession.uploadId);
  assert.ok(replaced.thumbnailUrl.endsWith(".jpg"));
  assert.equal(h.r2Objects.has(freeSession3.videoKey), false);

  // 8. Delete: non-owner rejected, owner deletes DB + R2
  await assert.rejects(
    () => service.deleteProductVideo("prod-1", "user-paid"),
    /غير مصرح/,
  );
  const delRes = await service.deleteProductVideo("prod-1", "user-free");
  assert.equal(delRes.deleted, true);
  assert.equal(h.r2Objects.has(replaceSession.videoKey), false);
});

test("ProductVideosService.cleanupExpiredOrphanUploads cleans expired orphans and preserves active/ready media", async () => {
  const { VideoPolicyService, ProductVideosService } = await loadModules();
  const h = createHarness();
  const policyService = new VideoPolicyService({ get: () => undefined });
  const service = new ProductVideosService(
    h.mediaRepository,
    h.productRepository,
    h.storeRepository,
    h.dataSource,
    h.storageService,
    policyService,
    h.redisService,
  );

  const past = new Date(Date.now() - 60_000);
  const future = new Date(Date.now() + 300_000);

  h.mediaMap.set("expired-pending", {
    id: "expired-pending",
    productId: "prod-1",
    storeId: "store-free",
    mediaType: "VIDEO",
    storageKey: "products/prod-1/videos/expired-pending.mp4",
    thumbnailKey: "products/prod-1/videos/expired-pending.jpg",
    status: "PENDING_UPLOAD",
    expiresAt: past,
  });
  h.r2Objects.set("products/prod-1/videos/expired-pending.mp4", Buffer.from("orphan"));
  h.r2Objects.set("products/prod-1/videos/expired-pending.jpg", Buffer.from("orphan-thumb"));

  h.mediaMap.set("active-pending", {
    id: "active-pending",
    productId: "prod-1",
    storeId: "store-free",
    mediaType: "VIDEO",
    storageKey: "products/prod-1/videos/active-pending.mp4",
    thumbnailKey: null,
    status: "PENDING_UPLOAD",
    expiresAt: future,
  });
  h.r2Objects.set("products/prod-1/videos/active-pending.mp4", Buffer.from("active"));

  h.mediaMap.set("ready-old", {
    id: "ready-old",
    productId: "prod-2",
    storeId: "store-paid",
    mediaType: "VIDEO",
    storageKey: "products/prod-2/videos/ready-old.mp4",
    thumbnailKey: null,
    status: "READY",
    expiresAt: past,
  });
  h.r2Objects.set("products/prod-2/videos/ready-old.mp4", Buffer.from("ready"));

  const res = await service.cleanupExpiredOrphanUploads(100);
  assert.equal(res.cleanedCount, 1);
  assert.equal(h.mediaMap.has("expired-pending"), false);
  assert.equal(h.r2Objects.has("products/prod-1/videos/expired-pending.mp4"), false);
  assert.equal(h.r2Objects.has("products/prod-1/videos/expired-pending.jpg"), false);
  assert.equal(h.mediaMap.has("active-pending"), true);
  assert.equal(h.mediaMap.has("ready-old"), true);
});

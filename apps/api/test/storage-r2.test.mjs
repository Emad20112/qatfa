import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const apiRoot = path.resolve(here, "..");

async function loadStorageService() {
  const { StorageService } = await import(
    pathToFileURL(
      path.join(apiRoot, "dist-smoke", "modules", "storage", "storage.service.js"),
    ).href
  );
  return StorageService;
}

function makeConfigService(values = {}) {
  return {
    get(key, defaultValue) {
      return key in values ? values[key] : defaultValue;
    },
  };
}

test("StorageService.buildPublicUrl strips leading/trailing slashes", async () => {
  const StorageService = await loadStorageService();
  const service = new StorageService(
    makeConfigService({ R2_PUBLIC_URL: "https://media.qatfa.com/" }),
  );
  assert.equal(
    service.buildPublicUrl("/products/123/videos/abc.mp4"),
    "https://media.qatfa.com/products/123/videos/abc.mp4",
  );
});

test("StorageService.createPresignedPutUrlForKey uses server-provided key", async () => {
  const StorageService = await loadStorageService();
  const service = new StorageService(
    makeConfigService({ R2_PUBLIC_URL: "https://media.qatfa.com" }),
  );
  const res = await service.createPresignedPutUrlForKey({
    key: "products/p1/videos/v1.mp4",
    contentType: "video/mp4",
    expiresInSeconds: 180,
  });
  assert.equal(res.key, "products/p1/videos/v1.mp4");
  assert.equal(res.publicUrl, "https://media.qatfa.com/products/p1/videos/v1.mp4");
  assert.equal(res.expiresInSeconds, 180);
  assert.ok(res.uploadUrl.includes("products/p1/videos/v1.mp4"));
});

test("StorageService.headObject returns exists: false when R2 is unconfigured", async () => {
  const StorageService = await loadStorageService();
  const service = new StorageService(makeConfigService({}));
  assert.equal(service.isR2Configured(), false);
  const head = await service.headObject("products/p1/videos/missing.mp4");
  assert.deepEqual(head, { exists: false });
});

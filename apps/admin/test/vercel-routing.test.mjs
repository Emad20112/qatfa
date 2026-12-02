import { readFileSync } from "node:fs";
import { test } from "node:test";
import assert from "node:assert/strict";

const config = JSON.parse(readFileSync(new URL("../vercel.json", import.meta.url), "utf8"));

test("admin API requests retain their path when routed to the API deployment", () => {
  const rewrite = config.rewrites.find(({ source }) => source === "/api/:path*");
  assert.ok(rewrite);
  assert.equal(rewrite.destination, "https://qatfa-black.vercel.app/api/:path*");

  for (const path of ["v1/admin/auth/login", "v1/admin/auth/refresh", "v1/admin/users"]) {
    assert.equal(
      rewrite.destination.replace(":path*", path),
      `https://qatfa-black.vercel.app/api/${path}`,
    );
  }
});

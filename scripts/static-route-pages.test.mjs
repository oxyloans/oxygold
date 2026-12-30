import assert from "node:assert/strict";
import { test } from "node:test";
import { mkdtemp, mkdir, readFile, writeFile, access, rm } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { generateRoutePages, staticRoutePages } from "./static-route-pages.mjs";
import { staticRoutes } from "./static-routes.mjs";

test("generates all concrete routes, retains standalone policy pages, and validates paths", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "oxygold-routes-"));
  try {
    const html = '<!doctype html><script type="module" src="/assets/main.js"></script>';
    await writeFile(path.join(dir, "index.html"), html);
    await writeFile(path.join(dir, "privacy-policy.html"), "Privacy policy HTML");
    await mkdir(path.join(dir, "physical-gold/account-deletion"), { recursive: true });
    await writeFile(path.join(dir, "physical-gold/account-deletion/index.html"), "Account deletion HTML");
    const result = await generateRoutePages(dir);
    assert.equal(result.generated.length + result.preserved.length, new Set(staticRoutes).size);
    for (const url of staticRoutes) {
      await access(path.join(dir, url.slice(1), "index.html"));
    }
    assert.equal(await readFile(path.join(dir, "physical-gold/privacy-policy/index.html"), "utf8"), "Privacy policy HTML");
    assert.equal(await readFile(path.join(dir, "physical-gold/account-deletion/index.html"), "utf8"), "Account deletion HTML");
    assert.equal(await readFile(path.join(dir, "physical-gold/account-delet/index.html"), "utf8"), "Account deletion HTML");
    assert.equal(await readFile(path.join(dir, "buy5gmsget5gms/index.html"), "utf8"), html);
    assert.equal(await readFile(path.join(dir, "admin/dashboard/index.html"), "utf8"), html);
    assert.equal(await readFile(path.join(dir, "voiceAssistant/welcome/index.html"), "utf8"), html);
    assert.equal(await readFile(path.join(dir, "campaign-admin/lucky-draws/index.html"), "utf8"), html);
    assert.deepEqual(await generateRoutePages(dir), result);
    await assert.rejects(generateRoutePages(dir, ["/physical-gold/product/:id"]), /Invalid static route/);
    await assert.rejects(generateRoutePages(dir, ["/../outside"]), /Invalid static route/);
    await assert.rejects(access(path.join(dir, "missing/index.html")));
    
    const plugin = staticRoutePages(["/fixture"]);
    await plugin.writeBundle({dir}, {"other.html": {}});
    await assert.rejects(access(path.join(dir, "fixture/index.html")));
    await plugin.writeBundle({dir}, {"index.html": {}});
    assert.equal(await readFile(path.join(dir, "fixture/index.html"), "utf8"), html);

    await writeFile(path.join(dir, "index.html"), '<script src="./assets/main.js"></script>');
    await assert.rejects(generateRoutePages(dir), /Relative Vite assets/);
  } finally {
    await rm(dir, {recursive: true, force: true});
  }
});

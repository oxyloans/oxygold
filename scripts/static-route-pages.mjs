import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { staticRoutes } from "./static-routes.mjs";

const validRoute = /^\/[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*$/;

// Preserve the intent of the existing Vercel rules if these real HTML
// files are present in the Vite output. Otherwise use the React shell.
const standaloneSources = new Map([
  ["/physical-gold/privacy-policy", "privacy-policy.html"],
  ["/physical-gold/account-delet", "physical-gold/account-deletion/index.html"],
]);

async function readIfPresent(filename) {
  try {
    return await readFile(filename, "utf8");
  } catch (error) {
    if (error.code === "ENOENT") return null;
    throw error;
  }
}

export async function generateRoutePages(outDir, routes = staticRoutes) {
  const html = await readFile(path.join(outDir, "index.html"), "utf8");

  if (/(?:src|href)\s*=\s*["'](?:\.\/)?assets\//i.test(html)) {
    throw new Error("Relative Vite assets: set base to '/' before generating route pages.");
  }

  const targets = new Set();
  for (const route of routes) {
    if (route === "/") continue;
    if (!validRoute.test(route)) {
      throw new Error("Invalid static route: " + route);
    }
    targets.add(route);
  }

  // Create the canonical account-deletion page before its older alias.
  const paths = [...targets].sort((a, b) =>
    Number(a === "/physical-gold/account-delet") -
    Number(b === "/physical-gold/account-delet")
  );

  const generated = [];
  const preserved = [];

  for (const route of paths) {
    const relative = route.slice(1) + "/index.html";
    const target = path.join(outDir, relative);
    const source = standaloneSources.get(route);
    const pageHtml = source
      ? (await readIfPresent(path.join(outDir, source))) ?? html
      : html;

    await mkdir(path.dirname(target), { recursive: true });

    try {
      // Never overwrite standalone public pages already copied by Vite.
      await writeFile(target, pageHtml, { encoding: "utf8", flag: "wx" });
      generated.push(relative);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
      if ((await readFile(target, "utf8")) === pageHtml) {
        generated.push(relative);
      } else {
        preserved.push(relative);
      }
    }
  }

  return { generated, preserved };
}

export function staticRoutePages(routes = staticRoutes) {
  return {
    name: "oxygold-static-route-pages",
    apply: "build",
    enforce: "post",
    async writeBundle(outputOptions, bundle) {
      if (!Object.prototype.hasOwnProperty.call(bundle, "index.html")) return;
      if (!outputOptions.dir) {
        throw new Error("Static routes require a Vite build output directory.");
      }

      const result = await generateRoutePages(outputOptions.dir, routes);

      console.log(`[static routes] ${result.generated.length} HTML files ready`);
      if (result.preserved.length) {
        console.log("[static routes] Preserved existing pages:", result.preserved);
      }
    },
  };
}

// Product photos are stored as base64 text in assets-b64/ so they can be
// committed through text-only tooling. This script materialises them into
// public/products/ before the Next.js build.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const srcDir = join(process.cwd(), "assets-b64");
const outDir = join(process.cwd(), "public", "products");
mkdirSync(outDir, { recursive: true });
mkdirSync(join(process.cwd(), "public", "brand"), { recursive: true });

for (const name of readdirSync(srcDir)) {
  if (!name.endsWith(".b64")) continue;
  const b64 = readFileSync(join(srcDir, name), "utf8").replace(/\s+/g, "");
  // "brand--x.webp.b64" materialises into public/brand/x.webp (used for
  // the transparent wordmark); everything else is a product photo.
  const out = name.startsWith("brand--")
    ? join(process.cwd(), "public", "brand", name.slice(7, -4))
    : join(outDir, name.slice(0, -4));
  writeFileSync(out, Buffer.from(b64, "base64"));
  console.log("decoded", name, "->", out);
}

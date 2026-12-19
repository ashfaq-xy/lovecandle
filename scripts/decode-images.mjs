// Product photos are stored as base64 text in assets-b64/ so they can be
// committed through text-only tooling. This script materialises them into
// public/products/ before the Next.js build.
import { readdirSync, readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

const srcDir = join(process.cwd(), "assets-b64");
const outDir = join(process.cwd(), "public", "products");
mkdirSync(outDir, { recursive: true });

for (const name of readdirSync(srcDir)) {
  if (!name.endsWith(".b64")) continue;
  const b64 = readFileSync(join(srcDir, name), "utf8").replace(/\s+/g, "");
  const out = join(outDir, name.slice(0, -4));
  writeFileSync(out, Buffer.from(b64, "base64"));
  console.log("decoded", name, "->", out);
}

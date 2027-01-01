// Deploy white-screen chunk reload guard (2 Jan 2027). Run: npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CHUNK_RELOAD_GAP_MS,
  isChunkLoadError,
  shouldChunkReload,
} from "../lib/chunk-reload-core.ts";

test("chunk load errors are recognised in every browser wording", () => {
  const chunkError = new Error("Loading chunk 123 failed.");
  chunkError.name = "ChunkLoadError";
  assert.equal(isChunkLoadError(chunkError), true);
  assert.equal(isChunkLoadError("ChunkLoadError: Loading chunk app failed"), true);
  assert.equal(
    isChunkLoadError(new TypeError("Failed to fetch dynamically imported module: https://lovecandle.in/_next/static/chunks/x.js")),
    true,
  );
  assert.equal(isChunkLoadError(new Error("Importing a module script failed.")), true);
  assert.equal(isChunkLoadError({ message: "error loading dynamically imported module" }), true);
});

test("normal errors never trigger a reload", () => {
  assert.equal(isChunkLoadError(new Error("Cannot read properties of undefined")), false);
  assert.equal(isChunkLoadError(new TypeError("Failed to fetch")), false);
  assert.equal(isChunkLoadError("Network request failed"), false);
  assert.equal(isChunkLoadError(null), false);
  assert.equal(isChunkLoadError(undefined), false);
  assert.equal(isChunkLoadError(42), false);
});

test("first chunk error reloads, second inside 10 seconds does not (no loop)", () => {
  const now = 1_700_000_000_000;
  assert.equal(shouldChunkReload({ pathname: "/shop", now, lastReloadAt: null }), true);
  assert.equal(shouldChunkReload({ pathname: "/", now, lastReloadAt: now - 1_000 }), false);
  assert.equal(
    shouldChunkReload({ pathname: "/shop", now, lastReloadAt: now - CHUNK_RELOAD_GAP_MS + 1 }),
    false,
  );
  assert.equal(
    shouldChunkReload({ pathname: "/shop", now, lastReloadAt: now - CHUNK_RELOAD_GAP_MS }),
    true,
  );
});

test("checkout never auto-reloads, even on the first chunk error", () => {
  const now = 1_700_000_000_000;
  assert.equal(shouldChunkReload({ pathname: "/checkout", now, lastReloadAt: null }), false);
  assert.equal(shouldChunkReload({ pathname: "/checkout/", now, lastReloadAt: null }), false);
  assert.equal(shouldChunkReload({ pathname: "/shop", now, lastReloadAt: null }), true);
});

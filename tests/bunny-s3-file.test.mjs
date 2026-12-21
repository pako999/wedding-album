import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");

function modules(overrides = {}) {
  const cache = new Map();
  const load = (path) => {
    if (path in overrides) return overrides[path];
    const full = resolve(root, path);
    if (cache.has(full)) return cache.get(full);
    const output = {};
    cache.set(full, output);
    const source = ts.transpileModule(readFileSync(full, "utf8"), {
      compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
    }).outputText;
    new Function("require", "exports", source)((name) => {
      if (name in overrides) return overrides[name];
      if (name.startsWith("@/")) return load(`${name.slice(2)}.ts`);
      if (name.startsWith(".")) {
        const next = resolve(dirname(full), name);
        return load(existsSync(`${next}.ts`) ? `${next}.ts` : next);
      }
      return require(name);
    }, output);
    return output;
  };
  return load;
}

function ftypBox(major, compatible = []) {
  const size = 16 + compatible.length * 4;
  const bytes = Buffer.alloc(size);
  bytes.writeUInt32BE(size, 0);
  bytes.write("ftyp", 4, 4, "ascii");
  bytes.write(major, 8, 4, "ascii");
  bytes.writeUInt32BE(0, 12);
  compatible.forEach((brand, index) => {
    bytes.write(brand, 16 + index * 4, 4, "ascii");
  });
  return bytes;
}

const heicBytes = ftypBox("heic", ["mif1", "heic"]);
const heifBytes = ftypBox("mif1", ["heif"]);
const avifBytes = ftypBox("avif", ["mif1", "avif"]);
const jpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xd9]);

test("HEIF helpers detect iPhone HEIC/HEIF without treating AVIF as unsupported", () => {
  const heif = modules()("lib/storage/heif.ts");

  assert.equal(heif.isHeifStorageKey("albums/a/photo.heic"), true);
  assert.equal(heif.isHeifStorageKey("albums/a/photo.HEIF"), true);
  assert.equal(heif.isHeifStorageKey("albums/a/photo.jpg"), false);
  assert.equal(heif.isHeifContentType("image/heic; charset=binary"), true);
  assert.equal(heif.isHeifContentType("image/jpeg"), false);

  assert.equal(heif.isHeifBytes(heicBytes), true);
  assert.equal(heif.isHeifBytes(heifBytes), true);
  assert.equal(heif.isHeifBytes(avifBytes), false);
  assert.equal(heif.isAvifBytes(avifBytes), true);
  assert.equal(heif.isHeifBytes(jpegBytes), false);

  assert.equal(heif.isHeifImage({ key: "albums/a/photo.heic" }), true);
  assert.equal(heif.isHeifImage({ contentType: "image/heif" }), true);
  assert.equal(heif.isHeifImage({ bytes: heicBytes, key: "albums/a/photo.jpg" }), true);
  assert.equal(heif.isHeifImage({ bytes: avifBytes, contentType: "image/avif" }), false);
  assert.equal(heif.heifContentType({ key: "albums/a/photo.heif" }), "image/heif");
  assert.equal(heif.heifContentType({ contentType: "image/heic" }), "image/heic");
  assert.equal(
    heif.isUnsupportedHeifDecodeError(
      new Error("heif: Error while loading plugin: Support for this compression format has not been built in"),
    ),
    true,
  );
  assert.equal(heif.isUnsupportedHeifDecodeError(new Error("Input buffer is empty")), false);
});

test("Sharp still cannot decode HEIC, which is why display variants must skip it", async () => {
  const sharp = require("sharp");
  await assert.rejects(
    () => sharp(heicBytes).rotate().resize({ width: 800 }).webp().toBuffer(),
    /heif|heic|unsupported|Input buffer|corrupt|bad seek|compression format/i,
  );
});

test("S3 display variants skip Sharp for HEIF/HEIC and keep WebP conversion for JPEG", async () => {
  const sharp = require("sharp");
  const { NextRequest } = require("next/server");
  const jpeg = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: "#855477" },
  }).jpeg().toBuffer();

  let sharpCalls = 0;
  const trackedSharp = (...args) => {
    sharpCalls += 1;
    return sharp(...args);
  };
  trackedSharp.default = trackedSharp;

  const album = {
    id: "album-heif",
    slug: "heif-album",
    isPublished: true,
    password: null,
  };

  const originals = new Map();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const entry = originals.get(String(url));
    if (!entry) return new Response("missing", { status: 404 });
    return new Response(entry.bytes, {
      status: 200,
      headers: {
        "content-type": entry.contentType,
        "content-length": String(entry.bytes.byteLength),
      },
    });
  };

  try {
    const load = modules({
      sharp: { default: trackedSharp },
      "@/lib/db": {
        db: {
          query: {
            albums: {
              findFirst: async () => album,
            },
          },
        },
      },
      "@/lib/album-request-access": { hasAlbumRequestAccess: async () => true },
      "@/lib/album-ownership": { checkAlbumOwnership: async () => ({ ok: false }) },
      "@/lib/storage/bunny-s3": {
        isBunnyS3Configured: () => true,
        createBunnyS3PresignedRead: async (key) => `https://s3.example.test/${key}`,
      },
    });
    const route = load("app/api/bunny-s3-file/[...key]/route.ts");

    originals.set("https://s3.example.test/albums/album-heif/photo.heic", {
      bytes: heicBytes,
      contentType: "image/heic",
    });
    originals.set("https://s3.example.test/albums/album-heif/photo.jpg", {
      bytes: jpeg,
      contentType: "image/jpeg",
    });
    originals.set("https://s3.example.test/albums/album-heif/mislabeled.jpg", {
      bytes: heicBytes,
      contentType: "application/octet-stream",
    });

    const heicResponse = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?width=800&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(heicResponse.status, 200);
    assert.equal(heicResponse.headers.get("content-type"), "image/heic");
    assert.equal(
      heicResponse.headers.get("cache-control"),
      "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400",
    );
    assert.deepEqual(Buffer.from(await heicResponse.arrayBuffer()), heicBytes);
    assert.equal(sharpCalls, 0);

    const mislabeled = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/mislabeled.jpg?width=800&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "mislabeled.jpg"] }) },
    );
    assert.equal(mislabeled.status, 200);
    assert.equal(mislabeled.headers.get("content-type"), "image/heic");
    assert.deepEqual(Buffer.from(await mislabeled.arrayBuffer()), heicBytes);
    assert.equal(sharpCalls, 0);

    const jpegResponse = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.jpg?width=800&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.jpg"] }) },
    );
    assert.equal(jpegResponse.status, 200);
    assert.equal(jpegResponse.headers.get("content-type"), "image/webp");
    const webp = Buffer.from(await jpegResponse.arrayBuffer());
    const info = await sharp(webp).metadata();
    assert.equal(info.format, "webp");
    assert.equal(info.width, 800);
    assert.equal(sharpCalls, 1);

    album.password = "secret";
    const protectedHeic = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?width=800&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(protectedHeic.status, 200);
    assert.equal(protectedHeic.headers.get("cache-control"), "private, no-store");
    assert.equal(sharpCalls, 1);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve, dirname } from "node:path";
import ts from "typescript";

const require = createRequire(import.meta.url);
const root = resolve(import.meta.dirname, "..");
const sampleHeic = readFileSync(resolve(root, "tests/fixtures/sample.heic"));

function modules(overrides = {}) {
  const cache = new Map();
  const load = (path) => {
    if (path in overrides) return overrides[path];
    const full = resolve(root, path);
    if (cache.has(full)) return cache.get(full);
    const output = {};
    cache.set(full, output);
    const source = ts.transpileModule(readFileSync(full, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        target: ts.ScriptTarget.ES2022,
        esModuleInterop: true,
      },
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
  assert.equal(heif.isHeifBytes(sampleHeic), true);

  assert.equal(heif.isHeifImage({ key: "albums/a/photo.heic" }), true);
  assert.equal(heif.isHeifImage({ contentType: "image/heif" }), true);
  assert.equal(heif.isHeifImage({ bytes: heicBytes, key: "albums/a/photo.jpg" }), true);
  assert.equal(heif.isHeifImage({ bytes: avifBytes, contentType: "image/avif" }), false);
  assert.equal(
    heif.heifDisplayCacheKey("albums/album-heif/photo.heic"),
    "albums/album-heif/.heif-display/photo.jpg",
  );
  assert.equal(
    heif.isUnsupportedHeifDecodeError(
      new Error("heif: Error while loading plugin: Support for this compression format has not been built in"),
    ),
    true,
  );
  assert.equal(heif.isUnsupportedHeifDecodeError(new Error("Input buffer is empty")), false);
});

test("a real HEVC HEIC sample decodes to a browser JPEG without sending HEIC to Sharp", async () => {
  const sharp = require("sharp");
  const { decodeHeifToJpeg } = modules()("lib/storage/heif-display.ts");
  const jpeg = await decodeHeifToJpeg(sampleHeic);
  const info = await sharp(jpeg).metadata();
  assert.equal(info.format, "jpeg");
  assert.equal(info.width, 640);
  assert.equal(info.height, 480);
  assert.ok(jpeg.byteLength > 100);
});

test("S3 display variants convert HEIC to WebP, cache the JPEG master, and keep JPEG optimization", async () => {
  const sharp = require("sharp");
  const { NextRequest } = require("next/server");
  const jpeg = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: "#855477" },
  }).jpeg().toBuffer();

  const album = {
    id: "album-heif",
    slug: "heif-album",
    isPublished: true,
    password: null,
  };

  const originals = new Map();
  const cache = new Map();
  let originalReads = 0;
  let cacheWrites = 0;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => {
    const entry = originals.get(String(url));
    if (!entry) return new Response("missing", { status: 404 });
    originalReads += 1;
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
      sharp,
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
        getBunnyS3Object: async (key) => cache.get(key) ?? null,
        putBunnyS3Object: async (key, body) => {
          cacheWrites += 1;
          cache.set(key, Buffer.from(body));
        },
      },
    });
    const route = load("app/api/bunny-s3-file/[...key]/route.ts");

    originals.set("https://s3.example.test/albums/album-heif/photo.heic", {
      bytes: sampleHeic,
      contentType: "image/heic",
    });
    originals.set("https://s3.example.test/albums/album-heif/photo.jpg", {
      bytes: jpeg,
      contentType: "image/jpeg",
    });
    originals.set("https://s3.example.test/albums/album-heif/mislabeled.jpg", {
      bytes: sampleHeic,
      contentType: "application/octet-stream",
    });

    const heicResponse = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?width=320&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(heicResponse.status, 200);
    assert.equal(heicResponse.headers.get("content-type"), "image/webp");
    assert.equal(
      heicResponse.headers.get("cache-control"),
      "public, max-age=300, s-maxage=86400, stale-while-revalidate=86400",
    );
    const heicWebp = Buffer.from(await heicResponse.arrayBuffer());
    const heicInfo = await sharp(heicWebp).metadata();
    assert.equal(heicInfo.format, "webp");
    assert.equal(heicInfo.width, 320);
    assert.equal(originalReads, 1);
    assert.equal(cacheWrites, 1);
    assert.equal(cache.has("albums/album-heif/.heif-display/photo.jpg"), true);

    const cachedHeic = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?width=320&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(cachedHeic.status, 200);
    assert.equal(cachedHeic.headers.get("content-type"), "image/webp");
    assert.equal(originalReads, 1);
    assert.equal(cacheWrites, 1);

    const bareHeic = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(bareHeic.status, 200);
    assert.equal(bareHeic.headers.get("content-type"), "image/jpeg");
    assert.equal((await sharp(Buffer.from(await bareHeic.arrayBuffer())).metadata()).format, "jpeg");

    const download = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?download=1"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(download.status, 200);
    assert.equal(download.headers.get("content-type"), "image/heic");
    assert.deepEqual(Buffer.from(await download.arrayBuffer()), sampleHeic);

    const mislabeled = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/mislabeled.jpg?width=320&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "mislabeled.jpg"] }) },
    );
    assert.equal(mislabeled.status, 200);
    assert.equal(mislabeled.headers.get("content-type"), "image/webp");
    assert.equal((await sharp(Buffer.from(await mislabeled.arrayBuffer())).metadata()).format, "webp");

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

    album.password = "secret";
    const protectedHeic = await route.GET(
      new NextRequest("https://www.guestcam.si/api/bunny-s3-file/albums/album-heif/photo.heic?width=320&quality=82"),
      { params: Promise.resolve({ key: ["albums", "album-heif", "photo.heic"] }) },
    );
    assert.equal(protectedHeic.status, 200);
    assert.equal(protectedHeic.headers.get("content-type"), "image/webp");
    assert.equal(protectedHeic.headers.get("cache-control"), "private, no-store");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("album artwork uses the guest-photo S3 zone, never the legacy storage key", async () => {
  const originalFetch = globalThis.fetch;
  const env = {
    BUNNY_S3_ENDPOINT: "https://de-s3.storage.bunnycdn.com", BUNNY_S3_BUCKET: "bucket",
    BUNNY_S3_ACCESS_KEY: "access", BUNNY_S3_SECRET_KEY: "secret",
    BUNNY_STORAGE_API_KEY: "revoked", BUNNY_STORAGE_ZONE: "legacy",
  };
  const saved = Object.fromEntries(Object.keys(env).map((name) => [name, process.env[name]]));
  try {
    Object.assign(process.env, env);
    const calls = [];
    let status = 200;
    globalThis.fetch = async (url, init) => {
      calls.push({ url: new URL(url), init, bytes: Buffer.from(await init.body.arrayBuffer()) });
      return new Response("denied", { status });
    };
    const assets = modules()("lib/storage/album-assets.ts");
    assert.equal(assets.isAlbumAssetStorageConfigured(), true);
    const url = await assets.storeAlbumAsset("albums/a1/cover-x.webp", Buffer.from("cover"), "image/webp");
    assert.equal(url, "/api/bunny-s3-file/albums/a1/cover-x.webp");
    assert.equal(calls[0].url.host, "de-s3.storage.bunnycdn.com");
    assert.equal(calls[0].url.pathname, "/bucket/albums/a1/cover-x.webp");
    assert.ok(calls[0].url.searchParams.get("X-Amz-Signature"));
    assert.equal(calls[0].init.headers.AccessKey, undefined);
    assert.equal(calls[0].bytes.toString(), "cover");
    status = 401;
    await assert.rejects(assets.storeAlbumAsset("albums/a1/cover-y.webp", Buffer.from("x"), "image/webp"), /401/);
    delete process.env.BUNNY_S3_SECRET_KEY;
    assert.equal(assets.isAlbumAssetStorageConfigured(), false);
  } finally {
    globalThis.fetch = originalFetch;
    for (const [name, value] of Object.entries(saved)) {
      if (value === undefined) delete process.env[name]; else process.env[name] = value;
    }
  }
});

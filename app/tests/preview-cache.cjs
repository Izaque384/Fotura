// Run with node tests/preview-cache.cjs [--load]. No network, no real credentials.
// Exercise the route, Sharp, session validation and signer. Only storage & DB are simulated.
const assert = require("node:assert/strict"),
  ts = require("typescript"),
  fs = require("fs");
const { createHash } = require("node:crypto"),
  sharp = require("sharp");
const { NextRequest } = require("next/server");
const { setTimeout: delay } = require("timers/promises");
Object.assign(process.env, {
  R2_ACCOUNT_ID: "0".repeat(32),
  R2_ACCESS_KEY_ID: "1".repeat(32),
  R2_SECRET_ACCESS_KEY: "2".repeat(64),
  R2_MEDIA_BUCKET: "preview-test",
  GALLERY_SESSION_SECRET: "test-only",
});
const id = "11111111-1111-4111-8111-111111111111",
  owner = "22222222-2222-4222-8222-222222222222";
const gallery = {
  id,
  user_id: owner,
  etapa: "prova",
  prova: true,
  visivel: true,
  tem_senha: true,
  watermark_ativo: false,
  watermark_opacidade: 28,
  watermark_texto: "wm1:trm:Fotura",
};
let allowed = true,
  afterWrite,
  version = "one",
  sourceReads = 0,
  active = 0,
  peak = 0,
  puts = 0,
  reads = 0;
const profile = { nome_estudio: "Teste", logo_url: "/api/marca/" + owner + "/test.png" };
const db = {
  rpc: async () => ({ data: allowed }),
  from(table) {
    return {
      select() {
        return this;
      },
      eq() {
        return this;
      },
      in(_, keys) {
        return { data: keys.map((object_key) => ({ object_key })) };
      },
      maybeSingle() {
        return {
          data: { galerias: { ...gallery }, perfis: profile, senhas: { atualizado_em: version } }[table],
        };
      },
    };
  },
};
const Module = require("module"),
  originalLoad = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  if (name.endsWith("/supabase-server")) return { createServiceClient: () => db };
  return originalLoad.call(this, name, ...args);
};
require.extensions[".ts"] = (mod, file) =>
  mod._compile(
    ts.transpileModule(fs.readFileSync(file, "utf8"), {
      compilerOptions: {
        target: ts.ScriptTarget.ES2022,
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
      },
    }).outputText,
    file,
  );
const { GET } = require("../app/api/fotos/preview/route.ts");
const { nomeCookieGaleria, criarTokenGaleria } = require("../lib/gallery-access.ts");
const { ensurePreview } = require("../lib/preview-cache.server.ts");
const { readWatermark } = require("../lib/gallery-watermark-config.ts");
const { compositeWatermark } = require("../lib/gallery-watermark-composite.ts");
const token = criarTokenGaleria(id, id + ":one").valor;
const objects = new Map();
function object(body, headers = {}) {
  return {
    body,
    headers: {
      ...headers,
      etag: '"' + createHash("sha256").update(body).digest("hex") + '"',
      "last-modified": new Date().toUTCString(),
      "content-length": String(body.length),
    },
  };
}
let photo, thumb, logo;
global.fetch = async (url, opts = {}) => {
  const u = new URL(url),
    path = decodeURIComponent(u.pathname.slice(1)),
    method = opts.method || "GET";
  assert.equal(u.hostname, "preview-test." + "0".repeat(32) + ".r2.cloudflarestorage.com");
  const cache = path.startsWith("preview-cache/v1/");
  const item = cache
    ? objects.get(path)
    : path.startsWith("marca/")
      ? logo
      : path.includes("/thumbs/")
        ? thumb
        : photo;
  const h = new Headers(opts.headers);
  if (method === "PUT") {
    assert(cache);
    puts++;
    if ((h.has("if-none-match") && item) || (h.has("if-match") && item?.headers.etag !== h.get("if-match")))
      return new Response(null, { status: 412 });
    objects.set(path, object(Buffer.from(opts.body), Object.fromEntries(h)));
    if (!path.endsWith(".lock")) afterWrite?.();
    return new Response(null, { headers: objects.get(path).headers });
  }
  reads++;
  if (!item) return new Response(null, { status: 404 });
  if (h.has("if-match") && h.get("if-match") !== item.headers.etag)
    return new Response(null, { status: 412 });
  if (!cache && method === "GET") {
    sourceReads++;
    peak = Math.max(peak, ++active);
    await delay(5);
    active--;
  }
  return new Response(method === "HEAD" ? null : item.body, { headers: item.headers });
};
function call(file = "test", mode = "grade", auth = true) {
  return GET(
    new NextRequest(
      "https://test.invalid/api/fotos/preview?galeria=" + id + "&arquivo=" + file + ".jpg&modo=" + mode,
      { headers: auth ? { cookie: nomeCookieGaleria(id) + "=" + token } : {} },
    ),
  );
}
async function check(response) {
  assert.equal(response.status, 307);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal((await response.arrayBuffer()).byteLength, 0);
  const url = new URL(response.headers.get("location"));
  assert.match(url.pathname, /^\/preview-cache\/v1\/[a-f0-9]{64}$/);
  assert.match(url.searchParams.get("X-Amz-Signature"), /^[a-f0-9]{64}$/);
  assert(+url.searchParams.get("X-Amz-Expires") <= 60);
  const out = await fetch(url);
  assert.equal(out.headers.get("cache-control"), "private, no-store");
  return Buffer.from(await out.arrayBuffer());
}
async function main() {
  const svg = Buffer.from(
    '<svg width="2800" height="1600" xmlns="http://www.w3.org/2000/svg"><rect width="2800" height="1600" fill="#426285"/><circle cx="800" cy="500" r="410" fill="#efac86"/></svg>',
  );
  photo = object(await sharp(svg).withMetadata({ orientation: 6 }).jpeg().toBuffer());
  thumb = object(await sharp(svg).resize(1200).jpeg().toBuffer());
  logo = object(await sharp(svg).resize(320).png().toBuffer());
  assert.equal((await call("a", "grade", false)).status, 401);
  allowed = false;
  assert.equal((await call()).status, 429);
  allowed = true;
  gallery.visivel = false;
  assert.equal((await call()).status, 404);
  gallery.visivel = true;
  gallery.link_ate = "2020-01-01";
  assert.equal((await call()).status, 403);
  gallery.link_ate = null;
  for (const style of [null, "wm1:trm:Teste", "wm1:lrm:Teste"]) {
    gallery.watermark_ativo = !!style;
    gallery.watermark_texto = style;
    for (const mode of ["grade", "lightbox"]) {
      const grade = mode === "grade",
        input = grade ? thumb.body : photo.body,
        limit = grade ? 960 : 2560;
      const pipeline = sharp(input, { limitInputPixels: 65000000 })
        .rotate()
        .resize({
          width: limit,
          height: limit,
          fit: "inside",
          withoutEnlargement: true,
          kernel: sharp.kernel.lanczos3,
          fastShrinkOnLoad: grade,
        });
      const expected = style
        ? await compositeWatermark(
            input,
            readWatermark(style),
            28,
            grade ? 1080 : 2100,
            "Teste",
            style.includes(":l") ? logo.body : null,
          )
        : await (
            grade
              ? pipeline.webp({ quality: 88, effort: 2 })
              : pipeline.jpeg({ quality: 95, chromaSubsampling: "4:4:4" })
          ).toBuffer();
      const first = await call("quality", mode),
        bytes = await check(first);
      assert(bytes.equals(expected));
      assert.equal(first.headers.get("X-Preview-Cache"), "miss");
      const hit = await call("quality", mode);
      assert.equal(hit.headers.get("X-Preview-Cache"), "hit");
      assert((await check(hit)).equals(expected));
      console.log("identical", mode, style, bytes.length);
    }
  }
  const oldLogo = logo;
  logo = object(await sharp(svg).resize(100).png().toBuffer());
  assert.equal((await call("quality")).headers.get("X-Preview-Cache"), "miss");
  logo = oldLogo;
  afterWrite = () => {
    gallery.watermark_opacidade++;
  };
  assert.equal((await call("change")).status, 409);
  afterWrite = () => {
    version = "two";
  };
  assert.equal((await call("revoked")).status, 401);
  version = "one";
  afterWrite = () => {
    gallery.visivel = false;
  };
  assert.equal((await call("hidden")).status, 404);
  gallery.visivel = true;
  afterWrite = () => {
    photo = object(Buffer.from("changed"));
  };
  const oldPhoto = photo;
  assert.equal((await call("replaced")).status, 409);
  photo = oldPhoto;
  afterWrite = null;
  gallery.link_ate = new Date(Date.now() + 20000).toISOString();
  const near = await call("near");
  await check(near);
  assert(+new URL(near.headers.get("location")).searchParams.get("X-Amz-Expires") <= 20);
  gallery.link_ate = null;
  gallery.watermark_ativo = false;
  sourceReads = 0;
  const group = await Promise.all(Array.from({ length: 50 }, () => call("race")));
  await Promise.all(group.map(check));
  assert.equal(sourceReads, 1);
  await Promise.all(Array.from({ length: 10 }, (_, i) => call("parallel" + i).then(check)));
  assert.equal(peak, 2);
  // Simulate different Vercel instances with separate in-memory pending maps.
  const instances = Array.from({ length: 4 }, () => {
    delete require.cache[require.resolve("../lib/preview-cache.server.ts")];
    return require("../lib/preview-cache.server.ts").ensurePreview;
  });
  const key = "preview-cache/v1/" + "a".repeat(64);
  const lock = object(Buffer.from("abandoned"));
  objects.set(key + ".lock", lock);
  let count = 0;
  const generate = async () => {
    count++;
    return thumb.body;
  };
  await assert.rejects(ensurePreview(key, "image/jpeg", generate), /processamento/);
  assert.equal(count, 0);
  lock.headers["last-modified"] = new Date(Date.now() - 91000).toUTCString();
  await Promise.all(instances.map((ensure) => ensure(key, "image/jpeg", generate)));
  assert.equal(count, 1);
  const failedKey = "preview-cache/v1/" + "b".repeat(64);
  await assert.rejects(
    ensurePreview(failedKey, "image/jpeg", async () => {
      throw new Error("Sharp");
    }),
    /Sharp/,
  );
  assert(!objects.has(failedKey));
  console.log("OK access, revalidation, 50 simultaneous, peak 2, timeout and lease recovery");
  if (!process.argv.includes("--load")) return;
  objects.clear();
  puts = reads = sourceReads = 0;
  const timings = { miss: [], hit: [], wait: [] };
  let bytes = 0;
  const start = performance.now(),
    cpu = process.cpuUsage();
  for (let i = 0; i < 1000; i += 10) {
    gallery.tem_senha = i % 250 >= 50;
    gallery.watermark_ativo = i % 250 >= 100;
    gallery.watermark_texto = i % 250 >= 180 ? "wm1:lrm:Teste" : "wm1:trm:Teste";
    await Promise.all(
      Array.from({ length: 10 }, async (_, offset) => {
        const index = (i + offset) % 250,
          begin = performance.now();
        const response = await call("load" + index, index % 2 ? "grade" : "lightbox");
        const received = await check(response);
        bytes += received.length;
        timings[response.headers.get("X-Preview-Cache")].push(performance.now() - begin);
      }),
    );
  }
  assert.equal(timings.hit.length, 750);
  assert.equal(timings.miss.length, 250);
  assert.equal(bytes, 4 * ([...objects.values()].reduce((n, o) => n + o.body.length, 0) - 250 * 36));
  console.log({
    puts,
    reads,
    sourceReads,
    bytes,
    stored: [...objects.values()].reduce((n, o) => n + o.body.length, 0),
    elapsed: performance.now() - start,
    cpu: process.cpuUsage(cpu),
    rssKiB: process.resourceUsage().maxRSS,
  });
  for (const [state, t] of Object.entries(timings)) {
    t.sort((a, b) => a - b);
    console.log(state, t.length, t[Math.floor(t.length * 0.5)], t[Math.floor(t.length * 0.95)]);
  }
}
main().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});

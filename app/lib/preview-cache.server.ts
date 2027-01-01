import "server-only";
import { createHash, randomUUID } from "node:crypto";
import { signPrivateR2ObjectUrl } from "./r2-storage";

export const privateCache = "private, no-store";
const leaseMs = 90_000;
const waitMs = 12_000;
const sleep = (n: number) => new Promise((resolve) => setTimeout(resolve, n));

export function previewKey(identity: unknown) {
  return "preview-cache/v1/" + createHash("sha256").update(JSON.stringify(identity)).digest("hex");
}

async function request(
  method: "GET" | "HEAD" | "PUT",
  key: string,
  init: RequestInit = {},
  deadline = Infinity,
) {
  const remaining = Math.min(15_000, deadline - Date.now());
  if (remaining < 1) throw new Error("Prévia em processamento");
  const response = await fetch(signPrivateR2ObjectUrl(method, key, 60), {
    ...init,
    method,
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(remaining),
  });
  if (
    !response.ok &&
    !(method === "HEAD" && response.status === 404) &&
    !(method === "PUT" && [409, 412, 429].includes(response.status))
  ) {
    throw new Error("R2 indisponível");
  }
  return response;
}

export async function versionOf(key: string, limit: number) {
  const { headers, ok } = await request("HEAD", key);
  if (!ok) return null;
  const etag = headers.get("etag"),
    size = Number(headers.get("content-length"));
  if (!etag || !(size > 0 && size <= limit)) throw new Error("Origem inválida");
  return { key, etag, size, modified: headers.get("last-modified") };
}

export async function readVersion(source: NonNullable<Awaited<ReturnType<typeof versionOf>>>) {
  const r = await request("GET", source.key, { headers: { "If-Match": source.etag } });
  if (r.headers.get("etag") !== source.etag || Number(r.headers.get("content-length")) !== source.size)
    throw new Error("Origem alterada");
  return Buffer.from(await r.arrayBuffer());
}

// Only completed images are signable. Locks never share an object with a photo.
async function ready(key: string, mime: string, deadline = Infinity) {
  const r = await request("HEAD", key, {}, deadline);
  if (!r.ok) return false;
  if (
    r.headers.get("content-type") !== mime ||
    r.headers.get("cache-control") !== privateCache ||
    !(Number(r.headers.get("content-length")) > 0)
  )
    throw new Error("Prévia inválida");
  return true;
}

async function acquire(key: string, deadline: number) {
  const lock = key + ".lock";
  const old = await request("HEAD", lock, {}, deadline);
  let condition: Record<string, string> = { "If-None-Match": "*" };
  if (old.ok) {
    const stamp = Date.parse(old.headers.get("last-modified") || "");
    const etag = old.headers.get("etag");
    if (!etag || !Number.isFinite(stamp) || Date.now() - stamp < leaseMs) return false;
    condition = { "If-Match": etag };
  }
  // Never blindly delete another writer's lease. Each takeover changes the ETag.
  const r = await request("PUT", lock, { body: randomUUID(), headers: condition }, deadline);
  return r.ok;
}

const pool = globalThis as typeof globalThis & { foturaPreviewSlots?: number };
async function withSlot<T>(deadline: number, job: () => Promise<T>) {
  while ((pool.foturaPreviewSlots ?? 0) >= 2) {
    if (Date.now() >= deadline) throw new Error("Fila cheia");
    await sleep(60 + Math.random() * 60);
  }
  pool.foturaPreviewSlots = (pool.foturaPreviewSlots ?? 0) + 1;
  try {
    return await job();
  } finally {
    pool.foturaPreviewSlots--;
  }
}

// Coalesce local waiters before occupying additional slots or polling R2.
// Independent instances still arbitrate through conditional object writes.
const pending = new Map<string, Promise<string>>();
export async function ensurePreview(key: string, mime: string, generate: () => Promise<Buffer>) {
  const other = pending.get(key);
  if (other) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        other,
        new Promise<never>((_, reject) => {
          timer = setTimeout(() => reject(new Error("Prévia em processamento")), waitMs);
        }),
      ]);
      return "wait";
    } finally {
      clearTimeout(timer);
    }
  }
  const task = resolvePreview(key, mime, generate);
  pending.set(key, task);
  try {
    return await task;
  } finally {
    pending.delete(key);
  }
}

async function resolvePreview(key: string, mime: string, generate: () => Promise<Buffer>) {
  const deadline = Date.now() + waitMs;
  if (await ready(key, mime, deadline)) return "hit";
  const won = await withSlot(deadline, async () => {
    if (Date.now() >= deadline || !(await acquire(key, deadline))) return false;
    if (await ready(key, mime)) return true;
    const image = await generate();
    if (!image.length) throw new Error("Prévia vazia");
    const r = await request("PUT", key, {
      body: new Uint8Array(image),
      headers: {
        "Content-Type": mime,
        "Cache-Control": privateCache,
        "If-None-Match": "*",
      },
    });
    if (!r.ok && r.status !== 412) throw new Error("Falha ao gravar");
    if (!(await ready(key, mime))) throw new Error("Falha ao confirmar");
    return true;
  });
  if (won) return "miss";
  for (let pause = 180; Date.now() < deadline; pause = Math.min(1400, pause * 1.6)) {
    await sleep(Math.min(deadline - Date.now(), pause + Math.random() * 100));
    if (await ready(key, mime, deadline)) return "wait";
  }
  throw new Error("Prévia em processamento");
}

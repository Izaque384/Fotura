import "server-only";
export function studioLogoPath(owner: string, url: unknown) {
  if (typeof url !== "string") return null;
  // Never fetch an arbitrary URL or accept a caller-supplied object key.
  let path = url.startsWith("/api/marca/") ? url.slice("/api/marca/".length) : "";
  if (!path) {
    try {
      const parsed = new URL(url);
      const expected = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "");
      const prefix = "/storage/v1/object/public/marca/";
      if (parsed.origin === expected.origin && parsed.pathname.startsWith(prefix))
        path = decodeURIComponent(parsed.pathname.slice(prefix.length));
    } catch {
      return null;
    }
  }
  const filename = path.slice(owner.length + 1);
  if (
    !path.startsWith(owner + "/") ||
    !/^[A-Za-z0-9][A-Za-z0-9._-]{0,189}$/.test(filename) ||
    filename.includes("..")
  )
    return null;
  return path;
}

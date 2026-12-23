type Reservation = { created_at: string; upload_id: string | null };

// Only unexpired pending reservations enter this check. A multipart upload
// must stay protected for its full ticket lifetime, even in a mixed project.
export function projectUploadGuard(rows: Reservation[], now: number, confirmed: unknown) {
  if (rows.some(row => row.upload_id !== null ||
      !(Date.parse(row.created_at) <= now - 60 * 60 * 1000))) return "blocked";
  return rows.length && confirmed !== true ? "confirm" : "allow";
}

type PendingPhoto = Reservation & {object_key:string; expires_at:string};

// Advisory only. Do not count reservations as photos or mix final deliveries
// with the originals added through /upload.
export function interruptedGalleries(rows: PendingPhoto[], owner: string, now: number) {
  const stale = new Set<string>();
  const active = new Set<string>();
  for (const row of rows) {
    const [user, gallery, name, subpath] = row.object_key.split("/");
    if (user !== owner || !gallery || !name || subpath !== undefined) continue;
    const expired = Date.parse(row.expires_at) <= now;
    if (expired || projectUploadGuard([row], now, false) === "confirm") stale.add(gallery);
    else active.add(gallery);
  }
  for (const gallery of active) stale.delete(gallery);
  return stale;
}

type Reservation = { created_at: string; upload_id: string | null };

// Only unexpired pending reservations enter this check. A multipart upload
// must stay protected for its full ticket lifetime, even in a mixed project.
export function projectUploadGuard(rows: Reservation[], now: number, confirmed: unknown) {
  if (rows.some(row => row.upload_id !== null ||
      !(Date.parse(row.created_at) <= now - 60 * 60 * 1000))) return "blocked";
  return rows.length && confirmed !== true ? "confirm" : "allow";
}

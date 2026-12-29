import { createServiceClient } from "../../../lib/supabase-server";

// ISR: keep the last successful response while refreshing once a week.
export const dynamic = "force-static";
export const revalidate = 604800;

const testAccount = /teste|test[0-9@+._-]|example\.|muse|e2e|playwright|foturax?\.com\.br/i;

async function totals() {
  const db = createServiceClient();
  const admins = await db.from("admin_usuarios").select("user_id").throwOnError();
  const excluded = new Set<string>(admins.data.map(row => row.user_id));
  for (let page = 1; ; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 100 });
    if (error) throw error;
    const ids = data.users.map(user => user.id);
    if (!ids.length) break;
    const profiles = await db.from("perfis").select("id,nome_estudio").in("id", ids).throwOnError();
    for (const profile of profiles.data) {
      if (testAccount.test(profile.nome_estudio ?? "")) excluded.add(profile.id);
    }
    for (const user of data.users) {
      if (testAccount.test([user.email, user.user_metadata?.name].join(" "))) excluded.add(user.id);
    }
    if (ids.length < 100) break;
  }

  const options = { count: "exact", head: true } as const;
  const photos = db.from("fotura_media_objects").select("owner_id", options)
    .eq("bucket", "fotos").not("verified_at", "is", null)
    .filter("object_key", "match", "^[^/]+/[^/]+/(entrega/)?[^/]+$");
  const galleries = db.from("galerias").select("user_id", options);
  const downloads = db.from("produto_eventos").select("user_id", options)
    .in("evento", ["gallery_download_single", "gallery_download_all"]);
  if (excluded.size) {
    const ids = "(" + [...excluded].join(",") + ")";
    photos.not("owner_id", "in", ids);
    galleries.not("user_id", "in", ids);
    downloads.not("user_id", "in", ids);
  }
  const counts = await Promise.all([photos, galleries, downloads].map(async query => {
    const { count, error } = await query;
    if (error || count === null) throw new Error("Indicadores indisponíveis");
    const step = count >= 100 ? 100 : count >= 10 ? 10 : 1;
    return Math.floor(count / step) * step;
  }));
  return counts;
}

export async function GET() {
  // Local and CI builds without production credentials use the verified snapshot.
  if (process.env.NEXT_PUBLIC_SUPABASE_URL === "https://example.supabase.co" || !process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL)
    return Response.json([4700, 40, 600]);
  return Response.json(await totals());
}

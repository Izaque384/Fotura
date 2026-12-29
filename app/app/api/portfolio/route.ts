import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../lib/supabase-server";
import { requisicaoMesmoOrigin } from "../../../lib/request-security";
import { readBoundedRequestText } from "../../../lib/limited-request-body";
import { consumirRateLimit } from "../../../lib/rate-limit";
import { eligible } from "../../../lib/portfolio.server";
import { featureAccess } from "../../../lib/feature-access.server";
import { studioData, validation } from "../../../lib/portfolio";
export const dynamic = "force-dynamic";
const json = (body: unknown, status = 200) =>
  NextResponse.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store" },
  });
async function handle(req: NextRequest) {
  const write = req.method === "POST";
  if (write && !requisicaoMesmoOrigin(req))
    return json({ error: "Origem inválida." }, 403);
  const token = req.headers
    .get("authorization")
    ?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return json({ error: "Entre na sua conta." }, 401);
  const db = createServiceClient();
  const {
    data: { user },
  } = await db.auth.getUser(token);
  if (!user) return json({ error: "Sessão expirada." }, 401);
  if (!(await consumirRateLimit(req, "portfolio_editor", user.id, 60, 30)))
    return json({ error: "Aguarde um minuto e tente novamente." }, 429);
  const { data, error } = await db
    .from("perfis")
    .select("configs,nome_estudio")
    .eq("id", user.id)
    .maybeSingle();
  if (error) return json({ error: "Não foi possível abrir o perfil." }, 500);
  const configs = data?.configs ?? {};
  const current = studioData(configs.portfolio ?? { name: data?.nome_estudio });
  const access=await featureAccess(db,user.id);
  if (!write) {
    const works = (await eligible(user.id)).map(({ key, title, ref }) => ({
      key,
      title,
      image: "/p/" + ref + "/share-image",
    }));
    return json({
      studio: Boolean(access?.portfolio),
      profile: {
        ...current,
        works: current.works.filter((k) => works.some((w) => w.key === k)),
      },
      works,
    });
  }
  const body = await readBoundedRequestText(req, 8192)
    .then((t) => JSON.parse(t))
    .catch(() => null);
  if (!body || !["publish", "unpublish"].includes(body.action))
    return json({ error: "Ação inválida." }, 400);
  const profile =
    body.action === "unpublish"
      ? { ...current, published: false }
      : studioData({ ...body.profile, published: true });
  let projectIds: string[] = [];
  if (profile.published && !current.published) {
    if (!access) return json({error:"Não foi possível conferir o plano. Tente novamente."},503);
    if (!access.portfolio) return json({error:"Publicar o portfólio exige o plano Studio."},403);
  }
  if (profile.published) {
    if (body.consent !== true)
      return json(
        { error: "Confirme a autorização para exibir os trabalhos." },
        400,
      );
    const message = validation(profile);
    if (message) return json({ error: message }, 400);
    const list = await eligible(user.id);
    if (profile.works.some((key) => !list.some((f) => f.key === key)))
      return json(
        { error: "Um trabalho mudou. Atualize e revise as capas." },
        409,
      );
    projectIds = list
      .filter((f) => profile.works.includes(f.key))
      .map((f) => f.id);
    const taken = await db
      .from("perfis")
      .select("id")
      .neq("id", user.id)
      .eq("configs->portfolio->>slug", profile.slug)
      .eq("configs->portfolio->>published", "true")
      .limit(1);
    if (taken.error)
      return json({ error: "Não foi possível conferir o endereço." }, 500);
    if (taken.data?.length)
      return json({ error: "Esse endereço já está em uso." }, 409);
  }
  const saved = await db
    .from("perfis")
    .upsert(
      {
        id: user.id,
        configs: { ...configs, portfolio: { ...profile, projectIds } },
      },
      { onConflict: "id" },
    );
  return saved.error
    ? json({ error: "Não foi possível salvar o portfólio." }, 500)
    : json({ profile });
}
export async function GET(req: NextRequest) {
  return handle(req).catch(() =>
    json(
      { error: "Não foi possível acessar o portfólio. Tente novamente." },
      503,
    ),
  );
}
export async function POST(req: NextRequest) {
  return handle(req).catch(() =>
    json(
      { error: "Não foi possível acessar o portfólio. Tente novamente." },
      503,
    ),
  );
}

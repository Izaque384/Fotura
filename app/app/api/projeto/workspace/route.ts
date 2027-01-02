import { isProof, galleryStage } from "../../../../lib/delivery-state";
import { publishedWrites } from "../../../../lib/published-downloads";
import {preservedCover} from "../../../../lib/preserved-cover.server";
import { reserveInvite } from "../../../../lib/project-invite-limit";
import { projectInvite } from "../../../../lib/project-invite";
import { dataCalendarioExpirada } from "../../../../lib/date-only";
import { interruptedGalleries, projectUploadGuard } from "../../../../lib/project-upload-guard";
import {mapMediaBatches} from "../../../../lib/batch-in-filter";
import {galleryResponse} from "../../../../lib/large-gallery";
import { planoFotura, planoEfetivoAssinatura } from "../../../../lib/billing-plans";
import { estiloHeroEfetivo } from "../../../../lib/gallery-hero";
import {appearance,readAppearance} from "../../../../lib/gallery-appearance";
import { readEvent, validateEvent } from "../../../../lib/project-event";
import { projectShareVersion, readShareRevision, nextShareRevision } from "../../../../lib/project-share-version";
import { readSocialCrop, validateSocialCrop } from "../../../../lib/project-social-crop";
import { watermarkUpdate } from "../../../../lib/gallery-watermark-config";
import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "../../../../lib/supabase-server";
import { publicGalleryRef } from "../../../../lib/gallery-links";
import { publicProjectRef } from "../../../../lib/project-links";
import { hashDownloadPin } from "../../../../lib/gallery-download-access";
import { requisicaoMesmoOrigin } from "../../../../lib/request-security";
import { registrarErro } from "../../../../lib/observability";
import { uuidValido } from "../../../../lib/validation";
import { ordenarFotos, ordemFotosValida, type OrdemFotos } from "../../../../lib/gallery-photo-order";
import { consumirRateLimit } from "../../../../lib/rate-limit";
import { lerAbertura, validarAbertura, caminhoVideoValido, VIDEO_ABERTURA_BUCKET, VIDEO_ABERTURA_MAX_BYTES } from "../../../../lib/cinematic-intro";
import { MODELOS_PROJETO,modeloValido,configProjeto } from "../../../../lib/project-templates";
import { signPrivateMediaUrl, signPrivateMediaUrls } from "../../../../lib/media-storage";
import { listarCatalogoGaleriaHibrido, resumoCatalogoAtivo } from "../../../../lib/gallery-media-catalog";
import { variantePublicaDaGaleria } from "../../../../lib/public-gallery-media-variant";
import { caminhoCapaAtual } from "../../../../lib/project-cover-path.server";
import { isR2ReadEnabled, signPrivateR2ObjectUrl } from "../../../../lib/r2-storage";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function json(data: unknown, status = 200) {
  return NextResponse.json(data, { status, headers: { "Cache-Control": "no-store, private" } });
}

async function usuario(req: NextRequest) {
  const token = req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
  if (!token) return null;
  const supabase = createServiceClient();
  const { data, error } = await supabase.auth.getUser(token);
  return error ? null : data.user ?? null;
}

function slugify(valor: string) {
  return valor.trim().toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-").replace(/-+/g, "-").replace(/^-+|-+$/g, "") || "pasta";
}

async function projetoDoUsuario(projeto: string, userId: string) {
  const supabase = createServiceClient();
  const { data } = await supabase.from("galeria_projetos")
    .select("id,user_id,cliente_id,convite_email,convite_enviado_em,nome,descricao,slug,capa_galeria_id,capa_arquivo,modelo,prova,limite,prazo,link_ate,tem_senha,venda_extras_ativa,preco_foto_extra_centavos,download_ativo,download_individual,download_completo,download_tamanho,download_pin_hash,watermark_ativo,watermark_texto,watermark_opacidade,assistente_ativo,abertura_config,og_capa_autorizada,config_revisada_em,criado_em,atualizado_em")
    .eq("id", projeto).eq("user_id", userId).maybeSingle();
  return data ?? null;
}

async function urlCapa(projeto: {
  user_id: string;
  capa_galeria_id: string | null;
  capa_arquivo: string | null;
}) {
  if (!projeto.capa_galeria_id || !projeto.capa_arquivo) return null;
  const supabase = createServiceClient();
  const caminho = await caminhoCapaAtual(supabase, projeto.user_id, projeto.capa_galeria_id, projeto.capa_arquivo);
  return caminho ? signPrivateMediaUrl(supabase, "fotos", caminho, 60 * 60) : null;
}

async function urlsCapasPastas(userId: string, pastas: Array<{ id: unknown; capa: unknown }>) {
  const comCapa = pastas
    .map((g) => ({ id: String(g.id), capa: typeof g.capa === "string" && g.capa ? g.capa : null }))
    .filter((g): g is { id: string; capa: string } => Boolean(g.capa));
  const mapa = new Map<string, string>();
  if (!comCapa.length) return mapa;

  const supabase = createServiceClient();
  const entradas = await Promise.all(comCapa.map(async (g) => ({
    id: g.id,
    path: await caminhoCapaAtual(supabase, userId, g.id, g.capa),
  })));
  const thumbs = entradas.map(e => e.path).filter((path): path is string => Boolean(path));
  if (!thumbs.length) return mapa;
  const thumbPorPasta = new Map(entradas.filter(e => e.path).map(e => [e.path!, e.id]));
  const assinadas = await signPrivateMediaUrls(supabase, "fotos", thumbs, 60 * 60);
  for (const [path, signedUrl] of Object.entries(assinadas)) {
    const pastaId = thumbPorPasta.get(path);
    if (pastaId) mapa.set(pastaId, signedUrl);
  }

  return mapa;
}

async function interruptedUploads(db: ReturnType<typeof createServiceClient>, owner:string, ids:string[]) {
  const result = new Set<string>();
  const now = Date.now();
  for (let start=0; start<ids.length; start+=20) {
    const prefixes = ids.slice(start,start+20).map(id=>"object_key.like."+owner+"/"+id+"/%");
    const rows = [];
    for (let offset=0; ; offset+=500) {
      const {data,error} = await db.from("fotura_r2_upload_reservations")
        .select("object_key,created_at,expires_at,upload_id")
        .eq("owner_id",owner).eq("bucket","fotos").eq("state","pending")
        .or(prefixes.join(",")).order("id").range(offset,offset+499);
      if (error) throw error;
      rows.push(...data);
      if (data.length < 500) break;
    }
    for (const id of interruptedGalleries(rows,owner,now)) result.add(id);
  }
  return result;
}

export async function GET(req: NextRequest) {
  const user = await usuario(req);
  if (!user) return json({ error: "Não autorizado." }, 401);
  const projeto = req.nextUrl.searchParams.get("projeto")?.trim() ?? "";
  if (!uuidValido(projeto)) return json({ error: "Projeto inválido." }, 400);

  const supabase = createServiceClient();
  if(req.nextUrl.searchParams.get("resumoSelecao")==="1"){
    const {data:pastas,error}=await supabase.from("galerias")
      .select("id,etapa,entrega_publicada_em").eq("projeto_id",projeto).eq("user_id",user.id);
    if(error)return json({error:"Não foi possível atualizar as galerias."},503);
    if(!pastas?.length)return json({pastas:[]});
    const selecoes=await supabase.from("selecoes")
      .select("galeria,fotos,finalizada,comentarios,atualizado_em").in("galeria",pastas.map(g=>g.id));
    if(selecoes.error)return json({error:"Não foi possível atualizar a seleção."},503);
    const porId=new Map(selecoes.data.map(s=>[s.galeria,s]));
    return json({pastas:pastas.map(g=>({...g,selecao:porId.get(g.id)??null}))});
  }
  const p = await projetoDoUsuario(projeto, user.id);
  if (!p) return json({ error: "Projeto não encontrado." }, 404);

  const capaPasta = req.nextUrl.searchParams.get("capaPasta")?.trim();
  if (capaPasta) {
    if (!uuidValido(capaPasta)) return json({ error: "Galeria inválida." }, 400);
    const { data: pasta } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em,ordem_fotos,sequencia_principal,sequencia_entrega").eq("id", capaPasta)
      .eq("projeto_id", projeto).eq("user_id", user.id).maybeSingle();
    if (!pasta) return json({ error: "Galeria não encontrada." }, 404);

    let variante: "principal" | "entrega";
    try { variante = await variantePublicaDaGaleria(supabase, pasta); }
    catch { return json({ error: "Não foi possível verificar a entrega publicada." }, 503); }
    const { data: catalogo, error: catalogError } = await listarCatalogoGaleriaHibrido(supabase, user.id, capaPasta, variante);
    if (catalogError || !catalogo) return json({ error: "Não foi possível carregar as fotos." }, 500);
    const nomes = ordenarFotos(
      catalogo.map(foto => ({name: foto.nome, criadoEm: foto.criado_em})),
      pasta.ordem_fotos,
      variante === "entrega" ? pasta.sequencia_entrega : pasta.sequencia_principal
    ).map(foto => foto.name);
    if (!nomes.length) return json({ fotos: [] });

    const base = `${user.id}/${capaPasta}${variante === "entrega" ? "/entrega" : ""}`;
    return galleryResponse("fotos",{},nomes,async page=>{
      const paths=page.map(nome=>base+"/thumbs/"+nome);
      const signed=await signPrivateMediaUrls(supabase,"fotos",paths,15*60);
      return page.map((nome,i)=>({nome,url:signed[paths[i]]??""}));
    },req.signal);
  }

  const { data: pastas, error: pastasError } = await supabase.from("galerias")
    .select("id,slug,titulo,capa,ordem,ordem_fotos,visivel,etapa,prova,criado_em,entrega_publicada_em,download_ativo,download_individual,download_completo")
    .eq("projeto_id", projeto).eq("user_id", user.id)
    .order("ordem", { ascending: true }).order("criado_em", { ascending: true });
  if (pastasError) return json({ error: "Não foi possível carregar as galerias." }, 500);

  const ids = (pastas ?? []).map((g) => String(g.id));
  const refs = (pastas ?? []).map((g) => publicGalleryRef(String(g.slug || "pasta"), String(g.id)));
  const [clienteR, clientesR, selecoesR, vendasR, eventosR, presetsR, perfilR, assinaturaR, capa, capasPastas, pixR] = await Promise.all([
    p.cliente_id ? supabase.from("clientes").select("id,nome,email,telefone,avatar_path").eq("id", p.cliente_id).eq("user_id", user.id).maybeSingle() : Promise.resolve({ data: null }),
    supabase.from("clientes").select("id,nome,email,telefone").eq("user_id", user.id).order("nome"),
    ids.length ? supabase.from("selecoes").select("galeria,fotos,finalizada,comentarios,atualizado_em").in("galeria", ids) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("vendas_fotos").select("id,galeria,qtd_extras,valor_total_centavos,moeda,status,criado_em,pago_em").eq("fotografo_id", user.id).in("galeria", ids).order("criado_em", { ascending: false }).limit(100) : Promise.resolve({ data: [] }),
    ids.length ? supabase.from("produto_eventos").select("id,evento,entidade_id,detalhes,criado_em,sessao_id").eq("entidade", "galeria").in("entidade_id", [...ids, ...refs]).order("criado_em", { ascending: false }).limit(150) : Promise.resolve({ data: [] }),
    supabase.from("galeria_presets").select("id,nome,config,criado_em,atualizado_em").eq("user_id", user.id).order("atualizado_em", { ascending: false }),
    supabase.from("perfis").select("nome_estudio,cor_hero,hero_galeria_ativo,hero_galeria_estilo,hero_foto_capa_ativo").eq("id", user.id).maybeSingle(),
    supabase.from("assinaturas").select("plano_codigo,status").eq("user_id", user.id).maybeSingle(),
    urlCapa(p as typeof p & { user_id: string }).catch(()=>null),
    urlsCapasPastas(user.id, pastas ?? []),
    supabase.from("pix_perfis").select("preco_centavos").eq("fotografo_id",user.id).maybeSingle(),
  ]);

  const interruptions = interruptedUploads(supabase, user.id, (pastas ?? [])
    .filter(g=>g.etapa==="prova" && !g.entrega_publicada_em).map(g=>String(g.id)))
    .catch(error=>{
      registrarErro("project.workspace.upload_status", req, error, { projeto });
      return new Set<string>();
    });
  let contagens: Awaited<ReturnType<typeof resumoCatalogoAtivo>>[];
  try {
    contagens = await mapMediaBatches(pastas ?? [],(g) => resumoCatalogoAtivo(supabase, user.id, {
      ...g, id: String(g.id),
    }));
  } catch (error) {
    registrarErro("project.workspace.photo_count", req, error, { projeto });
    return json({ error: "Não foi possível conferir a quantidade de fotos. Atualize a página e tente novamente." }, 503);
  }
  const interrupted = await interruptions;
  const reservas:Record<string,string>={};
  const paths=contagens.flatMap(g=>g.path?[g.path]:[]);
  for(let i=0;i<paths.length;i+=150)Object.assign(reservas,await signPrivateMediaUrls(supabase,"fotos",paths.slice(i,i+150),3600).catch(()=>({})));
  const reservaProjeto=Object.values(reservas).find(url=>url!==capa)??null;
  const selecaoPorPasta = new Map((selecoesR.data ?? []).map((s) => [String(s.galeria), s]));
  const planoCodigo=String(assinaturaR.data?.plano_codigo??"sem_plano");
  const assinaturaAtiva=["active","trialing","past_due"].includes(String(assinaturaR.data?.status??""));
  const planoComVendas=assinaturaAtiva&&["legacy","essencial","profissional","studio"].includes(planoCodigo);
  const pixConfigurado=Boolean(pixR.data && perfilR.data?.nome_estudio);

  const perfil = perfilR.data;
  const recursos = planoFotura(assinaturaAtiva ? planoCodigo : "sem_plano").recursos;
  const saved = !recursos.heroFotoGaleria && p.capa_arquivo ? await preservedCover(supabase,p.id,user.id) : null;
  const capaPreservada = Boolean(saved && saved.gallery_id===p.capa_galeria_id && saved.filename===p.capa_arquivo);
  const heroAtivo = perfil?.hero_galeria_ativo && recursos.heroEstudio;
  return json({
    projeto: {
      ...p,
      ...(pastas?.length && pastas.every(g=>g.entrega_publicada_em) ? {
        download_ativo:pastas.every(g=>g.download_ativo),
        download_individual:pastas.every(g=>g.download_individual),
        download_completo:pastas.every(g=>g.download_completo)
      }:{}),
      capaPreservada,
      heroPreview: {
        studio: perfil?.nome_estudio || "",
        variant: heroAtivo ? estiloHeroEfetivo(perfil?.hero_galeria_estilo ?? "minimal", recursos.heroPremiumTech) : null,
        color: perfil?.cor_hero || "#F0EDF7",
        photo: capaPreservada || Boolean(heroAtivo && perfil?.hero_foto_capa_ativo && recursos.heroFotoGaleria),
      },
      download_tamanho: "original",
      download_pin_configurado: Boolean(p.download_pin_hash),
      download_pin_hash: undefined,
      publicRef: publicProjectRef(String(p.slug || "projeto"), String(p.id)),
      shareVersion: projectShareVersion(p),
      capaUrl: capa ?? capasPastas.values().next().value ?? reservaProjeto,
      reservaUrl:reservaProjeto,
      ogCapaUrl: await (async () => {
        const foto = readSocialCrop(p.abertura_config).foto;
        if (!foto) return null;
        const pasta = (pastas ?? []).find(g => g.id === foto.pastaId && g.visivel);
        if (!pasta) return null;
        try {
          const variante = await variantePublicaDaGaleria(supabase, pasta);
          return await signPrivateMediaUrl(supabase, "fotos", `${user.id}/${foto.pastaId}${variante === "entrega" ? "/entrega" : ""}/thumbs/${foto.arquivo}`, 60 * 60);
        } catch { return null; }
      })(),
    },
    cliente: clienteR.data ? {
      ...clienteR.data,
      avatarUrl: clienteR.data.avatar_path
        ? await signPrivateMediaUrl(supabase, "client-avatars", clienteR.data.avatar_path, 60 * 60).catch(() => null)
        : null,
    } : null,
    clientes: clientesR.data ?? [],
    pastas: (pastas ?? []).map((g, i) => ({
      ...g,
      etapa: galleryStage(g), prova: isProof(g),
      envioInterrompido: interrupted.has(String(g.id)),
      qtd: contagens[i]?.qtd ?? 0,
      publicRef: refs[i],
      capaUrl: capasPastas.get(String(g.id)) ?? capa ?? reservas[contagens[i]?.path??""] ?? null,
      selecao: selecaoPorPasta.get(String(g.id)) ?? null,
    })),
    vendas: vendasR.data ?? [],
    eventos: eventosR.data ?? [],
    presets: presetsR.data ?? [],
    comercial: {
      envioEmail: recursos.envioEmail,
      planoCodigo,
      assinaturaAtiva,
      pixConfigurado, precoPadrao:pixR.data?.preco_centavos??null,
      vendaFotosDisponivel: planoComVendas && pixConfigurado,
      planoComVendas,
    },
  });
}

type PatchBody = {
  projeto?: string;
  nome?: string;
  descricao?: string | null;
  clienteId?: string | null;
  prova?: boolean;
  limite?: number;
  prazo?: string | null;
  linkAte?: string | null;
  senha?: string | null;
  removerSenha?: boolean;
  vendaExtrasAtiva?: boolean;
  precoFotoExtraCentavos?: number | null;
  downloadAtivo?: boolean;
  downloadIndividual?: boolean;
  downloadCompleto?: boolean;
  editarIndividual?: boolean;
  editarZip?: boolean;
  downloadTamanho?: "original" | "web";
  downloadPin?: string | null;
  watermarkAtivo?: boolean;
  watermarkTexto?: string | null;
  watermarkOpacidade?: number;
  assistenteAtivo?: boolean;
  appearance?:unknown;
  evento?: unknown;
  abertura?: unknown;
  ogCapaAutorizada?: boolean;
  socialCrop?: unknown;
  capaPastaId?: string | null;
  capaArquivo?: string | null;
  removerCapa?: boolean;
};

export async function PATCH(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) return json({ error: "Origem inválida." }, 403);
  const user = await usuario(req);
  if (!user) return json({ error: "Não autorizado." }, 401);
  let body: PatchBody;
  try { body = await req.json() as PatchBody; } catch { return json({ error: "Dados inválidos." }, 400); }
  if (!uuidValido(body.projeto)) return json({ error: "Projeto inválido." }, 400);
  const supabase = createServiceClient();
  const p = await projetoDoUsuario(body.projeto!, user.id);
  if (!p) return json({ error: "Projeto não encontrado." }, 404);

  const update: Record<string, unknown> = { atualizado_em: new Date().toISOString() };
  if (body.nome !== undefined) {
    const nome = body.nome.trim().slice(0, 120);
    if (!nome) return json({ error: "Informe o nome do projeto." }, 400);
    update.nome = nome;
  }
  if (body.descricao !== undefined) update.descricao = body.descricao?.trim().slice(0, 500) || null;
  if (body.clienteId !== undefined) {
    if (body.clienteId) {
      if (!uuidValido(body.clienteId)) return json({ error: "Cliente inválido." }, 400);
      const { data: cliente } = await supabase.from("clientes").select("id").eq("id", body.clienteId).eq("user_id", user.id).maybeSingle();
      if (!cliente) return json({ error: "Cliente não encontrado." }, 404);
      update.cliente_id = body.clienteId;
    } else update.cliente_id = null;
  }
  if (typeof body.prova === "boolean") update.prova = body.prova;
  if (body.limite !== undefined) {
    const limite = Math.round(Number(body.limite));
    if (!Number.isFinite(limite) || limite < 0 || limite > 100000) return json({ error: "Limite inválido." }, 400);
    update.limite = limite;
  }
  if (body.prazo !== undefined) update.prazo = body.prazo || null;
  if (body.linkAte !== undefined) update.link_ate = body.linkAte || null;
  if (typeof body.vendaExtrasAtiva === "boolean") update.venda_extras_ativa = body.vendaExtrasAtiva;
  if (body.precoFotoExtraCentavos !== undefined) {
    const preco = body.precoFotoExtraCentavos === null ? null : Math.round(Number(body.precoFotoExtraCentavos));
    if (preco !== null && (!Number.isFinite(preco) || preco < 100)) return json({ error: "O preço por foto extra deve ser de pelo menos R$ 1,00." }, 400);
    update.preco_foto_extra_centavos = preco;
  }
  if (typeof body.downloadAtivo === "boolean") update.download_ativo = body.downloadAtivo;
  if (typeof body.downloadIndividual === "boolean") update.download_individual = body.downloadIndividual;
  if (typeof body.downloadCompleto === "boolean") update.download_completo = body.downloadCompleto;
  // Nunca reativar a entrega reduzida, mesmo usando versões antigas do cliente.
  update.download_tamanho = "original";
  if (body.downloadPin !== undefined) {
    if (body.downloadPin === null || body.downloadPin.trim() === "") update.download_pin_hash = null;
    else {
      const pin = body.downloadPin.trim();
      if (!/^\d{4,8}$/.test(pin)) return json({ error: "O PIN deve ter de 4 a 8 dígitos." }, 400);
      update.download_pin_hash = hashDownloadPin(pin);
    }
  }
  Object.assign(update, watermarkUpdate(body));
  if (typeof body.assistenteAtivo === "boolean") update.assistente_ativo = body.assistenteAtivo;
  if (typeof body.ogCapaAutorizada === "boolean") update.og_capa_autorizada = body.ogCapaAutorizada;
  if (body.abertura !== undefined) {
    const abertura = validarAbertura(body.abertura);
    if (!abertura) return json({ error: "Configuração da abertura inválida. Escolha até três fotos e revise os campos." }, 400);
    if (abertura.video) {
      const path = abertura.video;
      if (!caminhoVideoValido(path) || !path.startsWith(`${user.id}/${body.projeto}/`))
        return json({ error: "O vídeo não pertence a este projeto." }, 403);
      // A newly uploaded R2 MP4 will not appear in Supabase Storage listings.
      // Check owner-bound private registry first; only legacy paths are listed.
      let r2Verified = false;
      let r2Registered = false;
      if (isR2ReadEnabled()) {
        const { data: object, error: registryError } = await supabase.from("fotura_media_objects")
          .select("bytes,content_type").eq("bucket", VIDEO_ABERTURA_BUCKET)
          .eq("object_key", path).eq("owner_id", user.id).maybeSingle();
        if (registryError) return json({ error: "Não foi possível conferir o vídeo no R2." }, 503);
        if (object) {
          r2Registered = true;
          try {
            const head = await fetch(signPrivateR2ObjectUrl("HEAD", path, 60), {
              method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(12_000),
            });
            const bytes = Number(head.headers.get("content-length"));
            const mime = head.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
            r2Verified = head.ok && Number.isSafeInteger(bytes) && bytes > 0 &&
              bytes <= VIDEO_ABERTURA_MAX_BYTES && bytes === Number(object.bytes) &&
              mime === "video/mp4" && object.content_type === "video/mp4";
          } catch {
            return json({ error: "Não foi possível verificar o MP4 privado no R2." }, 503);
          }
        }
      }
      if (r2Registered) {
        if (!r2Verified) return json({ error: "Vídeo R2 não passou na conferência de integridade." }, 422);
      } else {
        const nome = path.split("/").pop()!;
        const { data: objetos, error: videoErro } = await supabase.storage.from(VIDEO_ABERTURA_BUCKET)
          .list(`${user.id}/${body.projeto}`, { search: nome, limit: 100 });
        const video = objetos?.find((item) => item.id && item.name === nome);
        const bytes = Number(video?.metadata?.size ?? 0);
        if (videoErro || !video || bytes <= 0 || bytes > VIDEO_ABERTURA_MAX_BYTES ||
            String(video.metadata?.mimetype ?? "") !== "video/mp4") {
          return json({ error: "Vídeo de abertura inválido ou indisponível. Envie um MP4 de até 25 MB." }, 400);
        }
      }
    }
    if (abertura.ativo && abertura.fotos.length) {
      const ids = [...new Set(abertura.fotos.map((foto) => foto.pastaId))];
      const { data: permitidas, error: pastasErro } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em")
        .eq("projeto_id", body.projeto).eq("user_id", user.id).eq("visivel", true).in("id", ids);
      if (pastasErro || (permitidas ?? []).length !== ids.length) {
        return json({ error: "As fotos da abertura devem pertencer a galerias publicadas deste projeto." }, 400);
      }
      // Validar o mesmo catálogo que o seletor usa, inclusive a entrega final.
      try {
        const catalogos = new Map(await Promise.all((permitidas ?? []).map(async (pasta) => {
          const variante = await variantePublicaDaGaleria(supabase, pasta);
          const { data, error } = await listarCatalogoGaleriaHibrido(supabase, user.id, pasta.id, variante);
          if (error || !data) throw error || new Error("Catálogo indisponível");
          return [String(pasta.id), new Set(data.map(item => item.nome))] as const;
        })));
        if (abertura.fotos.some(foto => !catalogos.get(foto.pastaId)?.has(foto.arquivo))) {
          return json({ error: "Uma das fotografias da abertura não pertence mais à entrega publicada. Selecione novamente as fotos de reserva." }, 400);
        }
      } catch (error) {
        registrarErro("project.workspace.opening_catalog", req, error, { projeto: body.projeto });
        return json({ error: "Não foi possível conferir as fotografias da abertura. Tente novamente." }, 503);
      }
    }
    // Alterações em outras configurações não devem reapresentar a abertura aos clientes.
    const anterior = lerAbertura(p.abertura_config);
    const semVersao = (config: typeof abertura) => JSON.stringify({ ...config, versao: "" });
    if (semVersao(anterior) === semVersao(abertura)) abertura.versao = anterior.versao;
    update.abertura_config = { ...abertura, appearance:readAppearance(p.abertura_config), evento: readEvent(p.abertura_config), socialPreview: readSocialCrop(p.abertura_config), socialPreviewRevision: readShareRevision(p.abertura_config) };
  }

  if (body.appearance !== undefined) {
    update.abertura_config = { ...(update.abertura_config as object ?? p.abertura_config ?? {}), appearance:appearance(body.appearance) };
  }
  if (body.evento !== undefined) {
    const evento = validateEvent(body.evento);
    if (!evento) return json({ error: "Confira a data e o tipo do evento." }, 400);
    update.abertura_config = { ...(update.abertura_config as object ?? p.abertura_config ?? {}), evento };
  }

  if (body.socialCrop !== undefined) {
    const social = validateSocialCrop(body.socialCrop);
    if (!social) return json({ error: "Enquadramento de compartilhamento inválido." }, 400);
    const anterior = readSocialCrop(p.abertura_config);
    if (JSON.stringify(social) !== JSON.stringify(anterior)) {
      if (social.foto) {
        const { pastaId, arquivo } = social.foto;
        const { data: pasta } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em")
          .eq("id", pastaId).eq("projeto_id", body.projeto).eq("user_id", user.id).eq("visivel", true).maybeSingle();
        if (!pasta) return json({ error: "Escolha uma fotografia de uma galeria publicada deste projeto." }, 400);
        try {
          const variante = await variantePublicaDaGaleria(supabase, pasta);
          const { data: fotos, error } = await listarCatalogoGaleriaHibrido(supabase, user.id, pastaId, variante);
          if (error) throw error;
          if (!fotos?.some(f => f.nome === arquivo)) return json({ error: "A foto de compartilhamento não está mais disponível." }, 404);
        } catch { return json({ error: "Não foi possível verificar a foto de compartilhamento." }, 503); }
      }
      update.abertura_config = { ...(update.abertura_config as object ?? p.abertura_config ?? {}), socialPreview: social, socialPreviewRevision: nextShareRevision(p.abertura_config, social) };
    }
  }

  if (body.removerCapa) {
    update.capa_galeria_id = null;
    update.capa_arquivo = null;
  } else if (body.capaPastaId !== undefined || body.capaArquivo !== undefined) {
    if (!uuidValido(body.capaPastaId) || !body.capaArquivo || body.capaArquivo.includes("/") || body.capaArquivo.includes("\\")) {
      return json({ error: "Capa inválida." }, 400);
    }
    const { data: pasta } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em").eq("id", body.capaPastaId)
      .eq("projeto_id", body.projeto).eq("user_id", user.id).maybeSingle();
    if (!pasta) return json({ error: "A galeria da capa não pertence ao projeto." }, 400);
    let variante: "principal" | "entrega";
    try { variante = await variantePublicaDaGaleria(supabase, pasta); }
    catch { return json({ error: "Não foi possível verificar a entrega publicada." }, 503); }
    const { data: encontrados, error: coverError } = await listarCatalogoGaleriaHibrido(supabase, user.id, body.capaPastaId, variante);
    if (coverError) return json({ error: "Não foi possível verificar a foto de capa." }, 503);
    if (!(encontrados ?? []).some((item) => item.nome === body.capaArquivo)) {
      return json({ error: "A foto escolhida para capa não foi encontrada." }, 404);
    }
    update.capa_galeria_id = body.capaPastaId;
    update.capa_arquivo = body.capaArquivo;
  }

  const { error } = await supabase.from("galeria_projetos").update(update).eq("id", body.projeto).eq("user_id", user.id);
  if (error?.code==="42501" && error.message.startsWith("Recurso disponível")) return json({error:error.message},403);
  if (error) return json({ error: "Não foi possível salvar o projeto." }, 500);
  // A exclusão do MP4 antigo só ocorre depois de a nova configuração ter sido salva.
  if (body.abertura !== undefined) {
    const antigo = lerAbertura(p.abertura_config).video;
    const atual = lerAbertura(update.abertura_config).video;
    if (antigo && antigo !== atual && antigo.startsWith(`${user.id}/${body.projeto}/`)) {
      // Never send an R2-registered object to the legacy Supabase delete API.
      // Retain old R2 versions for explicit owner-scoped cleanup. A deletion
      // raced with concurrent project edits could remove a published video.
      let keepPrivateR2 = false;
      let registryFailed = false;
      if (isR2ReadEnabled()) {
        const { data: oldObject, error: oldError } = await supabase.from("fotura_media_objects")
          .select("object_key").eq("bucket", VIDEO_ABERTURA_BUCKET).eq("object_key", antigo)
          .eq("owner_id", user.id).maybeSingle();
        keepPrivateR2 = Boolean(oldObject);
        registryFailed = Boolean(oldError);
      }
      if (!keepPrivateR2 && !registryFailed) {
        await supabase.storage.from(VIDEO_ABERTURA_BUCKET).remove([antigo]);
      }
    }
  }
  // Os controles de prova e entrega são globais no workspace: manter cada pasta alinhada.
  // The project trigger already syncs download defaults to unpublished folders.
  for (const change of publishedWrites(body)) {
    let query = supabase.from("galerias").update(change.values)
      .eq("projeto_id",body.projeto).eq("user_id",user.id).not("entrega_publicada_em","is",null);
    if (change.other) query = query.eq(change.other,change.enabled!);
    const result = await query;
    if (result.error) return json({error:"Não foi possível atualizar os downloads das entregas. Tente novamente."},500);
  }
  const camposPasta = ["prova","limite","prazo","link_ate","download_tamanho","download_pin_hash","watermark_ativo","watermark_texto","watermark_opacidade","assistente_ativo"];
  const atualizarPastas = Object.fromEntries(Object.entries(update).filter(([campo])=>camposPasta.includes(campo)));
  if(Object.keys(atualizarPastas).length){
    // O tipo de prova é configurado no projeto, mas uma galeria já entregue
    // nunca pode voltar ao modo de seleção por sincronização das preferências.
    const { prova: provaAtualizada, ...camposCompartilhados } = atualizarPastas;
    if (Object.keys(camposCompartilhados).length) {
      const compartilhados = await supabase.from("galerias").update(camposCompartilhados)
        .eq("projeto_id",body.projeto).eq("user_id",user.id);
      if (compartilhados.error) return json({error:"O projeto foi salvo, mas não foi possível atualizar todas as galerias. Salve novamente antes de compartilhar."},500);
    }
    if (typeof provaAtualizada === "boolean") {
      const provasAbertas = await supabase.from("galerias").update({ prova: provaAtualizada })
        .eq("projeto_id",body.projeto).eq("user_id",user.id).neq("etapa","entrega").is("entrega_publicada_em",null);
      if (provasAbertas.error) return json({error:"O projeto foi salvo, mas não foi possível atualizar as provas em andamento."},500);
    }
  }

  const { data: pastas } = await supabase.from("galerias").select("id").eq("projeto_id", body.projeto).eq("user_id", user.id);
  const pastaIds = (pastas ?? []).map((g) => String(g.id));

  if (body.removerSenha) {
    const results = await Promise.all([
      supabase.from("projeto_senhas").delete().eq("projeto", body.projeto),
      pastaIds.length ? supabase.from("senhas").delete().in("galeria", pastaIds) : Promise.resolve({ error: null }),
      supabase.from("galeria_projetos").update({ tem_senha: false, atualizado_em: new Date().toISOString() }).eq("id", body.projeto).eq("user_id", user.id),
    ]);
    if (results.some(result => result.error)) return json({ error: "Não foi possível remover a senha." }, 500);
  } else if (body.senha !== undefined && body.senha !== null && body.senha.trim()) {
    const senha = body.senha.trim();
    if (senha.length > 256) return json({ error: "Senha muito longa." }, 400);
    const { error: senhaError } = await supabase.from("projeto_senhas").upsert({
      projeto: body.projeto, senha, atualizado_em: new Date().toISOString(),
    });
    if (senhaError) return json({ error: "Não foi possível atualizar a senha." }, 500);
    if (pastaIds.length) {
      const synced = await supabase.from("senhas").upsert(pastaIds.map((id) => ({ galeria: id, senha, atualizado_em: new Date().toISOString() })), { onConflict: "galeria" });
      if (synced.error) return json({ error: "Não foi possível sincronizar a senha das galerias." }, 500);
    }
    const activated = await supabase.from("galeria_projetos").update({ tem_senha: true, atualizado_em: new Date().toISOString() }).eq("id", body.projeto).eq("user_id", user.id);
    if (activated.error) return json({ error: "Não foi possível ativar a senha." }, 500);
  }

  const alteracoes = { ...update, download_pin_hash: undefined,
    shareVersion: projectShareVersion({...p,...update}),
    tem_senha: body.removerSenha ? false : Boolean(body.senha?.trim() || p.tem_senha) };
  return json({ ok: true, alteracoes });
}

type PostBody =
  | { acao: "criar_projeto"; nome?: string; descricao?: string | null; clienteId?: string | null; modelo?: string; prova?: boolean; presetId?: string | null }
  | { acao: "criar_pasta"; projetoId?: string; nome?: string }
  | { acao: "reordenar_pastas"; projetoId?: string; pastas?: string[] }
  | { acao: "atualizar_pasta"; projetoId?: string; pastaId?: string; nome?: string; visivel?: boolean; capaArquivo?: string | null; ordemFotos?: OrdemFotos }
  | { acao: "definir_capa_se_vazia"; projetoId?: string; pastaId?: string; arquivo?: string }
  | { acao: "convidar_cliente"; projetoId?: string; email?: string; requestId?: string }
  | { acao: "excluir_projeto"; projetoId?: string; confirmacao?: string; descartarEnvios?: boolean };

export async function POST(req: NextRequest) {
  if (!requisicaoMesmoOrigin(req)) return json({ error: "Origem inválida." }, 403);
  const user = await usuario(req);
  if (!user) return json({ error: "Não autorizado." }, 401);
  let body: PostBody;
  try { body = await req.json() as PostBody; } catch { return json({ error: "Dados inválidos." }, 400); }
  const escopoRate=body.acao==="excluir_projeto"?"project_delete":"project_write";
  const limiteRate=body.acao==="excluir_projeto"?8:120;
  const permitido=await consumirRateLimit(req,escopoRate,user.id,10*60,limiteRate);
  if(!permitido)return json({error:"Muitas alterações em pouco tempo. Aguarde alguns minutos e tente novamente."},429);
  const supabase = createServiceClient();

  if (body.acao === "criar_projeto") {
    const nome = body.nome?.trim().slice(0, 120) ?? "";
    if (!nome) return json({ error: "Informe o nome do projeto." }, 400);
    const clienteId = body.clienteId || null;
    if (clienteId) {
      if (!uuidValido(clienteId)) return json({ error: "Cliente inválido." }, 400);
      const { data: cliente } = await supabase.from("clientes").select("id").eq("id", clienteId).eq("user_id", user.id).maybeSingle();
      if (!cliente) return json({ error: "Cliente não encontrado." }, 404);
    }
    const modeloProjeto = modeloValido(body.modelo) ? body.modelo : "ensaio";
    if (body.prova !== undefined && typeof body.prova !== "boolean") {
      return json({ error: "O tipo de entrega informado é inválido." }, 400);
    }
    // O formato (uma ou várias galerias) e o fluxo (seleção ou entrega)
    // são independentes. Projetos antigos sem prova continuam compatíveis.
    const usaSelecao = modeloProjeto === "casamento" ? body.prova === true : modeloProjeto === "ensaio";
    let configuracao = modeloProjeto === "casamento" && usaSelecao
      ? MODELOS_PROJETO.ensaio.config
      : MODELOS_PROJETO[modeloProjeto].config;
    if(body.presetId){
      if(!uuidValido(body.presetId))return json({error:"Modelo inválido."},400);
      const {data:preset}=await supabase.from("galeria_presets").select("config").eq("id",body.presetId).eq("user_id",user.id).maybeSingle();
      if(!preset)return json({error:"Modelo não encontrado."},404);
      const validado=configProjeto(preset.config);if(!validado)return json({error:"Modelo incompatível."},400);
      configuracao=validado;
    }
    // A finalidade escolhida prevalece sobre presets, sem alterar os demais ajustes.
    configuracao = { ...configuracao, prova: usaSelecao, download_ativo:!usaSelecao, download_individual:!usaSelecao, download_completo:!usaSelecao };
    const { data, error } = await supabase.from("galeria_projetos").insert({
      ...configuracao,
      tem_senha: false,
      modelo: modeloProjeto,
      user_id: user.id,
      cliente_id: clienteId,
      nome,
      descricao: body.descricao?.trim().slice(0, 500) || null,
      slug: slugify(nome),
    }).select("id,nome,slug").single();
    if (error || !data) return json({ error: "Não foi possível criar o projeto." }, 500);
    // Seleção e entrega direta começam com uma única galeria real, sem exigir
    // que o fotógrafo crie uma pasta artificial antes de enviar as fotografias.
    if (modeloProjeto !== "casamento") {
      const { error: galeriaError } = await supabase.from("galerias").insert({
        ...configuracao,
        tem_senha: false,
        user_id: user.id,
        projeto_id: data.id,
        cliente_id: clienteId,
        slug: slugify(nome),
        titulo: nome,
        ordem: 0,
        visivel: true,
        etapa: "prova",
      });
      if (galeriaError) {
        registrarErro("project.create.initial_gallery", req, galeriaError, { modelo: modeloProjeto });
        // Não deixar um projeto de galeria única criado pela metade.
        await supabase.from("galeria_projetos").delete().eq("id", data.id).eq("user_id", user.id);
        return json({ error: "Não foi possível preparar a galeria do projeto. Tente novamente." }, 500);
      }
    }
    return json({ projeto: { ...data, modelo: modeloProjeto, publicRef: publicProjectRef(String(data.slug), String(data.id)) } }, 201);
  }

  if (body.acao === "criar_pasta") {
    if (!uuidValido(body.projetoId)) return json({ error: "Projeto inválido." }, 400);
    const nome = body.nome?.trim().slice(0, 120) ?? "";
    if (!nome) return json({ error: "Informe o nome da galeria." }, 400);
    const p = await projetoDoUsuario(body.projetoId!, user.id);
    if (!p) return json({ error: "Projeto não encontrado." }, 404);
    if (p.modelo === "ensaio" || p.modelo === "entrega") {
      const { count, error: countError } = await supabase.from("galerias").select("id", { count: "exact", head: true }).eq("projeto_id", body.projetoId).eq("user_id", user.id);
      if (countError) return json({ error: "Não foi possível verificar a galeria do projeto." }, 500);
      if ((count ?? 0) > 0) return json({ error: "Este modelo utiliza uma galeria única. Para várias galerias, escolha Projeto com galerias ao criar um novo projeto." }, 409);
    }
    const { data: ordemData } = await supabase.from("galerias").select("ordem").eq("projeto_id", body.projetoId).eq("user_id", user.id).order("ordem", { ascending: false }).limit(1);
    const ordem = Number(ordemData?.[0]?.ordem ?? -1) + 1;
    const { data, error } = await supabase.from("galerias").insert({
      user_id: user.id,
      projeto_id: body.projetoId,
      slug: slugify(nome),
      titulo: nome,
      cliente_id: p.cliente_id,
      prova: p.prova,
      limite: p.limite,
      prazo: p.prazo,
      link_ate: p.link_ate,
      download_ativo: p.download_ativo,
      download_individual: p.download_individual,
      download_completo: p.download_completo,
      download_tamanho: "original",
      download_pin_hash: null,
      watermark_ativo: p.watermark_ativo,
      watermark_texto: p.watermark_texto,
      watermark_opacidade: p.watermark_opacidade,
      assistente_ativo: p.assistente_ativo,
      ordem,
      visivel: true,
    }).select("id,slug,titulo,ordem,visivel").single();
    if (error || !data) return json({ error: "Não foi possível criar a galeria." }, 500);
    await supabase.from("galeria_projetos").update({ atualizado_em: new Date().toISOString() }).eq("id", body.projetoId).eq("user_id", user.id);
    return json({ pasta: data }, 201);
  }

  if (body.acao === "reordenar_pastas") {
    if (!uuidValido(body.projetoId) || !Array.isArray(body.pastas) || body.pastas.length > 200 || !body.pastas.every(uuidValido)) {
      return json({ error: "Ordem inválida." }, 400);
    }
    const { data: existentes } = await supabase.from("galerias").select("id").eq("projeto_id", body.projetoId).eq("user_id", user.id);
    const ids = (existentes ?? []).map((g) => String(g.id));
    if (ids.length !== body.pastas.length || ids.some((id) => !body.pastas!.includes(id))) return json({ error: "A lista de galerias está incompleta." }, 400);
    for (let i = 0; i < body.pastas.length; i++) {
      const { error } = await supabase.from("galerias").update({ ordem: i }).eq("id", body.pastas[i]).eq("projeto_id", body.projetoId).eq("user_id", user.id);
      if (error) return json({ error: "Não foi possível reordenar as galerias." }, 500);
    }
    await supabase.from("galeria_projetos").update({ atualizado_em: new Date().toISOString() }).eq("id", body.projetoId).eq("user_id", user.id);
    return json({ ok: true });
  }

  if (body.acao === "atualizar_pasta") {
    if (!uuidValido(body.projetoId) || !uuidValido(body.pastaId)) {
      return json({ error: "Galeria inválida." }, 400);
    }
    const projeto = await projetoDoUsuario(body.projetoId!, user.id);
    if (!projeto) return json({ error: "Projeto não encontrado." }, 404);

    const { data: pastaAtual } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em")
      .eq("id", body.pastaId).eq("projeto_id", body.projetoId).eq("user_id", user.id).maybeSingle();
    if (!pastaAtual) return json({ error: "Galeria não encontrada." }, 404);
    const update: Record<string, unknown> = {};
    if (body.capaArquivo !== undefined) {
      if (body.capaArquivo === null) update.capa = null;
      else {
        const arquivo = body.capaArquivo;
        if (typeof arquivo !== "string" || !arquivo || arquivo.length > 300 || arquivo.includes("/") || arquivo.includes("\\") || /[\u0000-\u001f\u007f]/.test(arquivo)) {
          return json({ error: "Capa inválida." }, 400);
        }
        let variante: "principal" | "entrega";
        try { variante = await variantePublicaDaGaleria(supabase, pastaAtual); }
        catch { return json({ error: "Não foi possível verificar a entrega publicada." }, 503); }
        const { data: encontrados, error: storageError } = await listarCatalogoGaleriaHibrido(supabase, user.id, body.pastaId, variante);
        if (storageError) return json({ error: "Não foi possível verificar a foto." }, 503);
        if (!(encontrados ?? []).some((item) => item.nome === arquivo)) {
          return json({ error: "A foto escolhida não pertence a esta galeria." }, 404);
        }
        update.capa = arquivo;
      }
    }
    if (body.nome !== undefined) {
      const nome = body.nome.trim().slice(0, 120);
      if (!nome) return json({ error: "Informe o nome da galeria." }, 400);
      update.titulo = nome;
    }
    if (typeof body.visivel === "boolean") update.visivel = body.visivel;
    if (body.ordemFotos !== undefined) {
      if (!ordemFotosValida(body.ordemFotos)) return json({ error: "Ordenação inválida." }, 400);
      update.ordem_fotos = body.ordemFotos;
    }
    if (!Object.keys(update).length) return json({ error: "Nenhuma alteração informada." }, 400);

    const { data: pasta, error } = await supabase.from("galerias")
      .update(update)
      .eq("id", body.pastaId)
      .eq("projeto_id", body.projetoId)
      .eq("user_id", user.id)
      .select("id,titulo,visivel,capa,ordem_fotos")
      .maybeSingle();
    if (error) return json({ error: "Não foi possível atualizar a galeria." }, 500);
    if (!pasta) return json({ error: "Galeria não encontrada." }, 404);

    await supabase.from("galeria_projetos")
      .update({ atualizado_em: new Date().toISOString() })
      .eq("id", body.projetoId)
      .eq("user_id", user.id);

    return json({ ok: true, pasta });
  }

  if (body.acao === "definir_capa_se_vazia") {
    if (!uuidValido(body.projetoId) || !uuidValido(body.pastaId) || !body.arquivo || body.arquivo.includes("/") || body.arquivo.includes("\\")) {
      return json({ error: "Capa inválida." }, 400);
    }
    const p = await projetoDoUsuario(body.projetoId!, user.id);
    if (!p) return json({ error: "Projeto não encontrado." }, 404);
    if (p.capa_arquivo) return json({ ok: true, alterada: false });
    const { data: pasta } = await supabase.from("galerias").select("id,etapa,prova,entrega_publicada_em").eq("id", body.pastaId).eq("projeto_id", body.projetoId).eq("user_id", user.id).maybeSingle();
    if (!pasta) return json({ error: "Galeria inválida." }, 400);
    let variante: "principal" | "entrega";
    try { variante = await variantePublicaDaGaleria(supabase, pasta); }
    catch { return json({ error: "Não foi possível verificar a entrega publicada." }, 503); }
    const { data: encontrados, error: storageError } = await listarCatalogoGaleriaHibrido(supabase, user.id, body.pastaId, variante);
    if (storageError) return json({ error: "Não foi possível verificar a fotografia." }, 503);
    if (!(encontrados ?? []).some((item) => item.nome === body.arquivo)) {
      return json({ error: "Foto não encontrada." }, 404);
    }
    const { error } = await supabase.from("galeria_projetos").update({
      capa_galeria_id: body.pastaId, capa_arquivo: body.arquivo, atualizado_em: new Date().toISOString(),
    }).eq("id", body.projetoId).eq("user_id", user.id).is("capa_arquivo", null);
    return error ? json({ error: "Não foi possível definir a capa." }, 500) : json({ ok: true, alterada: true });
  }

  if (body.acao === "convidar_cliente") {
    if (!uuidValido(body.projetoId) || !uuidValido(body.requestId)) return json({error:"Convite inválido."},400);
    const email=typeof body.email==="string"?body.email.trim():"";
    if(email.length>254 || !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email))
      return json({error:"Informe um endereço de e-mail válido."},400);
    const p=await projetoDoUsuario(body.projetoId!,user.id);
    if(!p)return json({error:"Projeto indisponível. Atualize a página."},404);
    const billing=await supabase.from("assinaturas").select("plano_codigo,status").eq("user_id",user.id).maybeSingle();
    if(billing.error)return json({error:"Não foi possível verificar seu plano. Tente novamente."},503);
    if(!planoEfetivoAssinatura(billing.data).recursos.envioEmail)
      return json({error:"Convites por e-mail estão disponíveis a partir do Essencial."},403);
    if(dataCalendarioExpirada(p.link_ate))return json({error:"Atualize a validade do link antes de enviar."},409);
    const profile=await supabase.from("perfis").select("nome_estudio,logo_url").eq("id",user.id).maybeSingle();
    if(profile.error)return json({error:"Não foi possível carregar a identidade do estúdio. Tente novamente."},503);
    const key=process.env.RESEND_API_KEY?.trim();
    if(!key)return json({error:"Envio indisponível. Entre em contato com o suporte."},503);
    const origin=(process.env.NEXT_PUBLIC_SITE_URL||"https://foturax.com.br").replace(/\/$/,"");
    const message=projectInvite(p,projectShareVersion(p),profile.data,origin);
    const from=process.env.FOTURA_EMAIL_FROM?.trim()||"Fotura <galerias@foturax.com.br>";
    const context = { projetoId: p.id, conviteId: body.requestId! };
    try {
      const blocked = await reserveInvite(p.id, email, args => supabase.rpc("consume_api_rate_limit", args));
      if (blocked) return json({error: blocked}, 429);
    } catch (error) {
      registrarErro("project.invite.limit", req, error, context);
      return json({error:"Não foi possível verificar o limite de convites. Tente novamente em alguns minutos."},503);
    }
    try {
      const response=await fetch("https://api.resend.com/emails",{
        method:"POST",signal:AbortSignal.timeout(15000),
        headers:{Authorization:"Bearer "+key,"Content-Type":"application/json","Idempotency-Key":"invite-"+p.id+"-"+body.requestId},
        body:JSON.stringify({from,to:[email],...message})
      });
      if (!response.ok) {
        registrarErro("project.invite.rejected", req, new Error("Resend recusou o convite"), {
          ...context, status: response.status, providerRequestId: response.headers.get("x-request-id")
        });
        return json({error: response.status === 429
          ? "O serviço de e-mail atingiu o limite de envios. Aguarde alguns minutos e tente novamente."
          : "O serviço de e-mail recusou o convite. Confira o endereço e, se o problema persistir, fale com o suporte."},502);
      }
      if (!(await response.json())?.id) throw new Error("Sem confirmação do Resend");
    }catch{
      registrarErro("project.invite.unconfirmed", req, new Error("Envio sem confirmação"), context);
      return json({error:"Não foi possível confirmar o envio. Tente novamente com o mesmo endereço."},503);
    }
    const sentAt=new Date().toISOString();
    try {
      const saved=await supabase.from("galeria_projetos")
        .update({convite_email:email,convite_enviado_em:sentAt})
        .eq("id",p.id).eq("user_id",user.id).select("id").single();
      if(saved.error)throw saved.error;
    }catch{
      return json({ok:true,email,sentAt,warning:"Convite enviado, mas não foi possível salvar o registro. Não é necessário reenviar."});
    }
    return json({ok:true,email,sentAt});
  }

  if (body.acao === "excluir_projeto") {
    if (!uuidValido(body.projetoId)) return json({ error: "Projeto inválido." }, 400);
    const projeto = await projetoDoUsuario(body.projetoId!, user.id);
    if (!projeto) return json({ error: "Projeto não encontrado." }, 404);

    const confirmacao = body.confirmacao?.trim() ?? "";
    if (!confirmacao || confirmacao !== String(projeto.nome)) {
      return json({ error: "Digite o nome exato do projeto para confirmar a exclusão." }, 400);
    }

    // A limpeza de fotos R2 já está em produção via storage_cleanup_jobs.
    // Bloqueamos apenas uploads ainda em andamento e vídeos R2, que exigem outro escopo de limpeza.
    if (isR2ReadEnabled()) {
      const { data: folders, error: foldersError } = await supabase.from("galerias")
        .select("id").eq("projeto_id", body.projetoId).eq("user_id", user.id);
      if (foldersError) return json({ error: "Não foi possível conferir os arquivos do projeto." }, 503);
      const folderIds = (folders ?? []).map((folder) => String(folder.id));
      const reservations: { created_at: string; upload_id: string | null }[] = [];
      const now = Date.now();
      for (let start = 0; start < folderIds.length; start += 20) {
        const expressions = folderIds.slice(start, start + 20)
          .map((id) => "object_key.like." + user.id + "/" + id + "/%");
        // Fotos confirmadas no R2 são removidas pela fila persistente criada
        // transacionalmente pelo trigger BEFORE DELETE de cada galeria.
        // Não bloqueie a exclusão por haver fotos válidas no catálogo.
        // Pick the strongest blocker per batch: any multipart first, otherwise
        // the newest simple upload. Keep all keys for verified worker cleanup.
        const { data: pendingPhotos, error: pendingError } = await supabase
          .from("fotura_r2_upload_reservations").select("created_at,upload_id")
          .eq("bucket", "fotos").eq("owner_id", user.id)
          .eq("state", "pending").gt("expires_at", new Date(now).toISOString())
          .or(expressions.join(","))
          .order("upload_id", { ascending: false, nullsFirst: false })
          .order("created_at", { ascending: false }).limit(1);
        if (pendingError) return json({ error: "Não foi possível conferir os envios de fotos. Tente novamente." }, 503);
        reservations.push(...(pendingPhotos ?? []));
      }
      const guard = projectUploadGuard(reservations, now, body.descartarEnvios);
      if (guard === "blocked") return json({
        error: "Há fotos sendo enviadas neste projeto agora. Aguarde o envio terminar e tente excluir novamente.",
      }, 409);
      if (guard === "confirm") return json({
        code: "CONFIRM_UPLOAD_DISCARD",
        error: "Há envios iniciados há pelo menos uma hora que não foram concluídos. Ao excluir o projeto, as fotos ainda em envio serão descartadas. Esta ação não pode ser desfeita.",
      }, 409);
      const { data: videos, error: videoError } = await supabase.from("fotura_media_objects")
        .select("object_key").eq("bucket", VIDEO_ABERTURA_BUCKET).eq("owner_id", user.id)
        .like("object_key", user.id + "/" + body.projetoId + "/%").limit(1);
      if (videoError) return json({ error: "Não foi possível conferir os vídeos do projeto. Tente novamente." }, 503);
      if ((videos ?? []).length) return json({
        error: "Este projeto tem vídeos de abertura que impedem a exclusão. Entre em contato com o suporte. Nenhum arquivo foi removido.",
      }, 409);
      const { data: pendingVideos, error: pendingVideoError } = await supabase
        .from("fotura_r2_upload_reservations").select("object_key")
        .eq("bucket", VIDEO_ABERTURA_BUCKET).eq("owner_id", user.id)
        .like("object_key", user.id + "/" + body.projetoId + "/%").limit(1);
      if (pendingVideoError) return json({ error: "Não foi possível conferir os envios de vídeos. Tente novamente." }, 503);
      if ((pendingVideos ?? []).length) return json({
        error: "Há envios de vídeo pendentes neste projeto. Aguarde a conclusão e tente excluir novamente.",
      }, 409);
    }

    // Não excluir o registro sem primeiro remover os vídeos privados. A limpeza
    // das fotografias continua na fila persistente das galerias.
    const prefixo = `${user.id}/${body.projetoId}`;
    const { data: arquivosVideo, error: listaVideoErro } = await supabase.storage.from(VIDEO_ABERTURA_BUCKET)
      .list(prefixo, { limit: 100 });
    if (listaVideoErro) return json({ error: "Não foi possível verificar os vídeos antes da exclusão." }, 503);
    const caminhosVideo = (arquivosVideo ?? []).filter((item) => item.id).map((item) => `${prefixo}/${item.name}`);
    if (caminhosVideo.length) {
      const { error: apagarVideoErro } = await supabase.storage.from(VIDEO_ABERTURA_BUCKET).remove(caminhosVideo);
      if (apagarVideoErro) return json({ error: "Não foi possível excluir os vídeos do projeto." }, 503);
    }
    const { data: galeriasRemovidas, error: exclusaoError } = await supabase.rpc("excluir_projeto_backend", {
      p_projeto: body.projetoId,
      p_user_id: user.id,
    });
    if (exclusaoError || galeriasRemovidas === null) {
      registrarErro("project.delete.database", req, exclusaoError ?? new Error("RPC retornou nulo"), { projeto: body.projetoId });
      return json({ error: "Não foi possível excluir o projeto." }, 500);
    }

    const ids = Array.isArray(galeriasRemovidas) ? galeriasRemovidas.map(String) : [];
    // Cada galeria excluída enfileira a limpeza do Supabase Storage e do R2
    // na mesma transação; o worker verifica DELETE + HEAD antes do ACK.

    return json({
      ok: true,
      galeriasExcluidas: ids.length,
      limpezaPendente: ids.length > 0,
      aviso: ids.length
        ? "O projeto foi excluído. A remoção dos arquivos está na fila e será verificada automaticamente."
        : undefined,
    });
  }

  return json({ error: "Ação inválida." }, 400);
}

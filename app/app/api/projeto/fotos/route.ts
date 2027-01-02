import { galleryStage } from "../../../../lib/delivery-state";
import {variantePublicaDaGaleria, type VariantePublica} from "../../../../lib/public-gallery-media-variant";
import {ordenarFotos} from "../../../../lib/gallery-photo-order";
import {NextRequest,NextResponse} from "next/server";
import {createServiceClient} from "../../../../lib/supabase-server";
import {requisicaoMesmoOrigin} from "../../../../lib/request-security";
import {uuidValido} from "../../../../lib/validation";
import {consumirRateLimit} from "../../../../lib/rate-limit";
import {signPrivateMediaUrls} from "../../../../lib/media-storage";
import {listarCatalogoGaleriaHibrido} from "../../../../lib/gallery-media-catalog";
import {deleteProofs,validPhotoBatch} from "../../../../lib/delete-gallery-photos";
import {isR2ReadEnabled,r2PhysicalKey,signPrivateR2ObjectUrl} from "../../../../lib/r2-storage";

export const dynamic="force-dynamic";
export const runtime="nodejs";
function json(v:unknown,s=200){return NextResponse.json(v,{status:s,headers:{"Cache-Control":"no-store, private"}})}
async function session(req:NextRequest){
 const token=req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1];
 if(!token)return null;const {data,error}=await createServiceClient().auth.getUser(token);return error?null:data.user??null;
}
function nomeValido(x:unknown):x is string{return typeof x==="string"&&x.length>0&&x.length<=300&&!/[\\/\u0000-\u001f\u007f]/.test(x)&&x!=="."&&x!==".." }
async function pastaDoProjeto(db:ReturnType<typeof createServiceClient>,uid:string,projeto:string,pasta:string){
 const {data}=await db.from("galerias").select("id,projeto_id,user_id,etapa,prova,capa,visivel,entrega_publicada_em,ordem_fotos,sequencia_principal,sequencia_entrega").eq("id",pasta).eq("projeto_id",projeto).eq("user_id",uid).maybeSingle();
 return data ? {...data, etapa: galleryStage(data)} : data;
}
async function nomesNaPasta(db:ReturnType<typeof createServiceClient>,uid:string,id:string,variante:VariantePublica="principal"){
 const {data,error}=await listarCatalogoGaleriaHibrido(db,uid,id,variante);
 if(error||!data)throw error||new Error("Não foi possível listar os arquivos da galeria.");
 return new Set(data.map(x=>x.nome).filter(nomeValido));
}
export async function GET(req:NextRequest){
 const user=await session(req);if(!user)return json({error:"Não autorizado."},401);
 const projeto=req.nextUrl.searchParams.get("projeto")??"",pasta=req.nextUrl.searchParams.get("pasta")??"";
 const offset=Number(req.nextUrl.searchParams.get("offset")??0);
 if(!Number.isSafeInteger(offset)||offset<0)return json({error:"Posição inválida."},400);
 if(!uuidValido(projeto)||!uuidValido(pasta))return json({error:"Parâmetros inválidos."},400);
 const db=createServiceClient();const source=await pastaDoProjeto(db,user.id,projeto,pasta);
 if(!source)return json({error:"Galeria não encontrada."},404);
 // Uploads append to the principal catalog. Do not sign previews for a count.
 const uploadCount=req.nextUrl.searchParams.get("totalEnvio")==="1";
 const variante=uploadCount?"principal":await variantePublicaDaGaleria(db,source).catch(()=>null);
 if(!variante)return json({error:"Não foi possível verificar a entrega publicada."},503);
 const {data:catalogo,error}=await listarCatalogoGaleriaHibrido(db,user.id,pasta,variante);
 if(error||!catalogo)return json({error:"Não foi possível listar as fotos."},500);
 if(uploadCount)return json({total:catalogo.length});
 const todos=ordenarFotos(catalogo.map(x=>({name:x.nome,criadoEm:x.criado_em})),source.ordem_fotos,variante==="principal"?source.sequencia_principal:source.sequencia_entrega);
 const base= user.id+"/"+pasta+(variante==="entrega"?"/entrega":"");
 const nomes=todos.slice(offset,offset+120).map(x=>x.name);
 const urls=await signPrivateMediaUrls(db,"fotos",nomes.map(n=>`${base}/thumbs/${n}`),3600);
 const previews=new Map(Object.entries(urls).map(([key,url])=>[key.split("/").at(-1),url]));
 return json({total:todos.length,fotos:nomes.map(nome=>({nome,thumb:previews.get(nome)??null})),hasMore:todos.length>offset+120,proximoOffset:offset+nomes.length,capa:source.capa,etapa:source.etapa,variante,publicadaEm:source.entrega_publicada_em});
}
export async function POST(req:NextRequest){
 if(!requisicaoMesmoOrigin(req))return json({error:"Origem inválida."},403);
 const user=await session(req);if(!user)return json({error:"Não autorizado."},401);
 if(!await consumirRateLimit(req,"project_write",user.id,10*60,120))return json({error:"Muitas operações. Aguarde alguns minutos."},429);
 const b=await req.json().catch(()=>({})) as {acao?:string;projeto?:string;pasta?:string;destino?:string;fotos?:string[];foto?:string};
 if(!uuidValido(b.projeto)||!uuidValido(b.pasta))return json({error:"Projeto ou galeria inválidos."},400);
 const db=createServiceClient();const origem=await pastaDoProjeto(db,user.id,b.projeto,b.pasta);
 if(!origem)return json({error:"Galeria não encontrada."},404);
 if(b.acao==="capa"){
  if(!nomeValido(b.foto))return json({error:"Foto inválida."},400);
  const variante=await variantePublicaDaGaleria(db,origem).catch(()=>null);
  if(!variante)return json({error:"Não foi possível verificar a entrega publicada."},503);
  const existentes=await nomesNaPasta(db,user.id,b.pasta,variante);
  if(!existentes.has(b.foto))return json({error:"A foto não pertence a esta galeria."},404);
  const {error}=await db.from("galerias").update({capa:b.foto}).eq("id",b.pasta).eq("projeto_id",b.projeto).eq("user_id",user.id);
  if(!error){
    const sync=await db.from("galeria_projetos").update({capa_galeria_id:b.pasta,capa_arquivo:b.foto})
      .eq("user_id",user.id).eq("id",b.projeto).in("modelo",["ensaio","entrega"]);
    if(sync.error)return json({error:"Capa da galeria salva. Não foi possível atualizar a capa do projeto."},500);
  }
  return error?json({error:"Não foi possível definir a capa."},500):json({ok:true});
 }
 if(b.acao!=="mover")return json({error:"Operação não reconhecida."},400);
 if(!uuidValido(b.destino)||b.destino===b.pasta)return json({error:"Escolha outra galeria do mesmo projeto."},400);
 if(!Array.isArray(b.fotos)||!b.fotos.length||b.fotos.length>25||b.fotos.some(x=>!nomeValido(x))||new Set(b.fotos).size!==b.fotos.length)return json({error:"Selecione até 25 fotos válidas por operação."},400);
 const dest=await pastaDoProjeto(db,user.id,b.projeto,b.destino);
 if(!dest)return json({error:"Galeria de destino não encontrada neste projeto."},404);
 // Nunca movimentar arquivos cuja seleção, venda ou entrega já possa depender do nome e da pasta.
 if(origem.etapa!=="prova"||dest.etapa!=="prova")return json({error:"Só é possível mover fotos entre galerias ainda em prova, antes da entrega."},409);
 const [{data:selecoes,error:erroSelecoes},{data:vendas,error:erroVendas}]=await Promise.all([
   db.from("selecoes").select("galeria").in("galeria",[origem.id,dest.id]).limit(1),
   db.from("vendas_fotos").select("id").in("galeria",[origem.id,dest.id]).limit(1),
 ]);
 if(erroSelecoes||erroVendas)return json({error:"Não foi possível validar o histórico das galerias. Tente novamente."},503);
 if((selecoes??[]).length||(vendas??[]).length)return json({error:"Essas galerias já possuem seleções ou vendas. Mantenha a organização atual para proteger o histórico do cliente."},409);
 const [srcNames,dstNames]=await Promise.all([nomesNaPasta(db,user.id,origem.id),nomesNaPasta(db,user.id,dest.id)]);
 if(b.fotos.some(n=>!srcNames.has(n)||dstNames.has(n)))return json({error:"Alguma foto não existe na origem ou já tem o mesmo nome no destino."},409);
 if(isR2ReadEnabled()){
  // Do not execute legacy Storage.move for verified R2 files. A mixed-
  // provider move must be copy+verified before changing metadata and source.
  const keys=b.fotos.map(nome=>user.id+"/"+origem.id+"/"+nome);
  const {data:stored,error:r2Error}=await db.from("fotura_media_objects")
    .select("object_key").eq("bucket","fotos").in("object_key",keys);
  if(r2Error)return json({error:"Não foi possível verificar a origem dos arquivos."},503);
  if((stored??[]).length)return json({
    error:"A movimentação de fotografias armazenadas no R2 ainda está em preparação. Nenhum arquivo foi movido."
  },409);
 }
 const thumbNames=new Set<string>();
 for(let offset=0;;offset+=100){const r=await db.storage.from("fotos").list(`${user.id}/${origem.id}/thumbs`,{limit:100,offset});if(r.error)return json({error:"Não foi possível verificar as miniaturas."},500);for(const x of r.data??[])if(x.id!==null)thumbNames.add(x.name);if((r.data??[]).length<100)break}
 const movidas:string[]=[];
 for(const nome of b.fotos){
  const de=`${user.id}/${origem.id}/${nome}`,para=`${user.id}/${dest.id}/${nome}`;
  const um=await db.storage.from("fotos").move(de,para);
  if(um.error)return json({error:"Falha ao mover arquivo. Atualize a lista antes de tentar novamente.",movidas},500);
  let mini=false;
  if(thumbNames.has(nome)){
   const thumb=await db.storage.from("fotos").move(`${user.id}/${origem.id}/thumbs/${nome}`,`${user.id}/${dest.id}/thumbs/${nome}`);
   if(thumb.error){await db.storage.from("fotos").move(para,de);return json({error:"Falha ao mover a miniatura. A operação foi interrompida.",movidas},500)}
   mini=true;
  }
  const meta=await db.from("galeria_foto_metadata").update({galeria_id:dest.id}).eq("galeria_id",origem.id).eq("user_id",user.id).eq("variante","principal").eq("nome",nome);
  if(meta.error){
   await db.storage.from("fotos").move(para,de);
   if(mini)await db.storage.from("fotos").move(`${user.id}/${dest.id}/thumbs/${nome}`,`${user.id}/${origem.id}/thumbs/${nome}`);
   return json({error:"Falha ao atualizar os metadados. Operação interrompida.",movidas},500);
  }
  if(origem.capa===nome)await db.from("galerias").update({capa:null}).eq("id",origem.id).eq("user_id",user.id);
  await db.from("galeria_projetos").update({capa_arquivo:null,capa_galeria_id:null}).eq("id",b.projeto).eq("user_id",user.id).eq("capa_galeria_id",origem.id).eq("capa_arquivo",nome);
  movidas.push(nome);
 }
 await db.from("galeria_projetos").update({atualizado_em:new Date().toISOString()}).eq("id",b.projeto).eq("user_id",user.id);
 return json({ok:true,movidas});
}

// Save identifiers only. Never use a stored sequence to grant access to media.
export async function PATCH(req:NextRequest){
 if(!requisicaoMesmoOrigin(req))return json({error:"Origem inválida."},403);
 const user=await session(req);
 if(!user)return json({error:"Não autorizado."},401);
 if(!await consumirRateLimit(req,"project_write",user.id,600,120))return json({error:"Aguarde antes de reordenar."},429);
 const b=await req.json().catch(()=>null);
 if(!b||!uuidValido(b.pasta))return json({error:"Galeria inválida."},400);
 const db=createServiceClient();
 const {data:g,error}=await db.from("galerias")
   .select("id,user_id,etapa,prova,entrega_publicada_em,ordem_fotos,sequencia_principal,sequencia_entrega,revisao_sequencia")
   .eq("id",b.pasta).eq("user_id",user.id).maybeSingle();
 if(error||!g)return json({error:"Galeria indisponível."},404);
 const mover=b.acao==="moverFoto";
 const variante=mover?await variantePublicaDaGaleria(db,g):b.variante;
 if(variante!=="principal"&&variante!=="entrega")return json({error:"Etapa inválida."},400);
 const campo=variante==="principal"?"sequencia_principal":"sequencia_entrega";
 const catalogo=await listarCatalogoGaleriaHibrido(db,user.id,g.id,variante);
 if(catalogo.error||!catalogo.data)return json({error:"Catálogo indisponível."},503);
 let nomes=ordenarFotos(catalogo.data.map(f=>({name:f.nome,criadoEm:f.criado_em})),mover?g.ordem_fotos:"upload",g[campo]).map(f=>f.name);
 if(mover){
   const de=nomes.indexOf(b.foto),para=nomes.indexOf(b.alvo);
   if(de<0||para<0)return json({error:"A galeria mudou. Atualize a lista."},409);
   nomes.splice(para,0,...nomes.splice(de,1));
 }else{
   if(b.acao!=="lote"||!Array.isArray(b.fotos)||!b.fotos.length)return json({error:"Lote inválido."},400);
   const disponiveis=new Set(nomes), lote=new Set<string>(b.fotos);
   if(!b.fotos.every((f:unknown)=>typeof f==="string"&&disponiveis.has(f)))return json({error:"Lote incompleto."},409);
   nomes=[...nomes.filter(n=>!lote.has(n)),...lote];
 }
 const gravado=await db.from("galerias").update({
   [campo]:nomes,revisao_sequencia:g.revisao_sequencia+1,...(mover?{ordem_fotos:"upload"}:{})
 }).eq("id",g.id).eq("user_id",user.id).eq("revisao_sequencia",g.revisao_sequencia).select("id").maybeSingle();
 if(gravado.error||!gravado.data)return json({error:"Não foi possível salvar a ordem. Atualize a lista."},409);
 return json({ok:true});
}

export async function DELETE(req:NextRequest){
 if(!requisicaoMesmoOrigin(req))return json({error:"Origem inválida."},403);
 const user=await session(req);
 if(!user)return json({error:"Não autorizado."},401);
 if(!await consumirRateLimit(req,"project_write",user.id,10*60,120))
   return json({error:"Muitas operações. Aguarde alguns minutos."},429);
 const body=await req.json().catch(()=>null);
 if(body?.confirmar!==true || !uuidValido(body.projeto) || !uuidValido(body.pasta) || !validPhotoBatch(body.fotos))
   return json({error:"Confirme as fotos que deseja excluir."},400);
 const db=createServiceClient();
 const source=await pastaDoProjeto(db,user.id,body.projeto,body.pasta);
 if(!source)return json({error:"Galeria não encontrada neste projeto."},404);
 let delivery;
 if(source.etapa==="entrega" || body.entrega!==undefined){
   if(source.etapa!=="entrega" || body.fotos.length!==1 || body.entrega?.foto!==body.fotos[0] ||
      body.entrega.publicadaEm!==source.entrega_publicada_em)
     return json({error:"Confirme uma única foto da entrega atual."},409);
   const variant=await variantePublicaDaGaleria(db,source).catch(()=>null);
   if(!variant || variant!==body.entrega.variante)
     return json({error:"A entrega mudou. Atualize a galeria."},409);
   const catalog=await nomesNaPasta(db,user.id,source.id,variant).catch(()=>null);
   if(!catalog)return json({error:"Não foi possível verificar as fotos entregues."},503);
   if(!catalog.has(body.fotos[0]) || catalog.size<2)
     return json({error:"Confira a foto escolhida. A entrega precisa manter pelo menos uma foto."},409);
   delivery={variant,publishedAt:source.entrega_publicada_em};
 }
 const result=await deleteProofs(db,{
   delivery,
   owner:user.id,project:source.projeto_id,gallery:source.id,names:body.fotos
 },async path=>{
   const key=r2PhysicalKey("fotos",path);
   const request=(method:"DELETE"|"HEAD")=>fetch(signPrivateR2ObjectUrl(method,key,60),{
     method,cache:"no-store",signal:AbortSignal.timeout(12000),redirect:"error"
   });
   const deleted=await request("DELETE");
   if(!deleted.ok && deleted.status!==404) throw Error();
   if((await request("HEAD")).status!==404) throw Error();
 });
 return json(result.body,result.status);
}

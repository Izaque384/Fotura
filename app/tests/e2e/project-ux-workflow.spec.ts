import {test,expect} from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import {MODELOS_PROJETO,configProjeto} from "../../lib/project-templates";

const root=process.cwd();
const read=(p:string)=>fs.readFileSync(path.join(root,p),"utf8");

test.describe("Fotura: UX dos projetos",()=>{
 test("modelos possuem configurações válidas e não carregam credenciais",()=>{
  for(const modelo of Object.values(MODELOS_PROJETO)){
   expect(configProjeto(modelo.config)).not.toBeNull();
   expect(JSON.stringify(modelo.config)).not.toContain("senha");
   expect(JSON.stringify(modelo.config)).not.toContain("cliente_id");
   expect(modelo.config.download_tamanho).toBe("original");
   expect(modelo.config.watermark_ativo).toBe(false);
  }
  expect(configProjeto({...MODELOS_PROJETO.ensaio.config,download_tamanho:"arquivos-secretos"})).toBeNull();
  expect(configProjeto({...MODELOS_PROJETO.ensaio.config,download_tamanho:"web",watermark_ativo:true})?.download_tamanho).toBe("original");
  expect(configProjeto({...MODELOS_PROJETO.ensaio.config,download_tamanho:"web",watermark_ativo:true})?.watermark_ativo).toBe(true);
  expect(configProjeto({...MODELOS_PROJETO.ensaio.config,limite:-1})).toBeNull();
 });
 test("a grade fotográfica preserva filtros, fluxo e acesso direto ao workspace",()=>{
  const codigo=read("app/dashboard/projetos/page.tsx");
  for(const t of ["Aguardando cliente","Seleção finalizada","Preparando entrega","Entregue","project-list project-grid","import Link from \"next/link\"","aria-label={`Abrir projeto ${p.nome}`}"])expect(codigo).toContain(t);
  expect(codigo).not.toContain('fotura-projetos-modo');
  expect(codigo).not.toContain('Visualização dos projetos');
  expect(codigo).not.toContain('setProjetoDetalhes');
  expect(codigo).toContain("fluxoProjeto");
  expect(codigo).toContain("estruturaProjeto");
 });
 test("novas pastas herdam o modelo e alterações do projeto são sincronizadas",()=>{
  const api=read("app/api/projeto/workspace/route.ts");
  for(const key of ["prova: p.prova",'download_tamanho: "original"',"watermark_ativo: p.watermark_ativo","const atualizarPastas = Object.fromEntries","if (compartilhados.error)","if (provasAbertas.error)"])expect(api).toContain(key);
 });
 test("compartilhamento revisa o acesso antes de enviar o link",()=>{
  const codigo=read("app/dashboard/ProjectShareCenter.tsx");
  for(const t of ["Copiar link","O link expirou","O download exige o PIN fornecido separadamente."])expect(codigo).toContain(t);
  expect(codigo).toContain("p.pastas.filter(x=>x.visivel)");
  expect(codigo).toContain("publicadas.some(x=>x.qtd>0) && !expirado");
  const projeto=read("app/dashboard/projetos/[id]/page.tsx");
  expect(projeto).toContain("abrirConfiguracoes()");
  expect(projeto).toContain("Download de originais");
  expect(codigo).toContain('disabled={!pronto}');
 });
 test("movimentações não alteram seleções e entregas",()=>{
  const rota=read("app/api/projeto/fotos/route.ts");
  const gerenciador=read("app/dashboard/ProjectPhotoManager.tsx");
  for(const t of ['.eq("projeto_id",projeto)',"origem.etapa!==\"prova\"","dest.etapa!==\"prova\"",'from("selecoes")','from("vendas_fotos")','from("galeria_foto_metadata")','b.fotos.length>25'])expect(rota).toContain(t);
  for(const t of ["Selecionar carregadas","selecionadas.slice(start,start+25)","Definir como capa","Mover fotos","Carregar mais fotos"])expect(gerenciador).toContain(t);
 });
 test("contagem do workspace inclui mídia final do R2 e não anuncia galeria entregue como vazia",()=>{
  const api=read("app/api/projeto/workspace/route.ts");
  const pagina=read("app/dashboard/projetos/[id]/page.tsx");
  const catalog = read("lib/gallery-media-catalog.ts");
  expect(api).toContain("resumoCatalogoAtivo(supabase, user.id");
  expect(catalog).toContain("variantePublicaDaGaleria(db, gallery)");
  expect(catalog).toContain("listarCatalogoGaleriaHibrido(db, userId, gallery.id, variant)");
  expect(catalog).not.toContain('supabase.rpc("listar_fotos_galeria_storage"');
  expect(catalog).toContain("if (error || !data) throw");
  expect(api).toContain("project.workspace.photo_count");
  expect(pagina).toContain('dados.pastas.every(x=>x.etapa==="entrega")?"Entregue"');
  expect(pagina).toContain('const fotosFinais=dados.pastas.filter(x=>x.etapa==="entrega").reduce((s,x)=>s+x.qtd,0);');
  expect(pagina).toContain('const entregaParcial=p.prova&&entregues>0&&entregues<dados.pastas.length;');
  expect(pagina).toContain('<Metric value={entregaParcial?fotosFinais:totalFotos} label={!p.prova?"Fotos":entregues&&entregues===dados.pastas.length||entregaParcial?"Fotos finais":dados.pastas.length?"Provas":"Fotos"}/>');
  expect(pagina).toContain('x.etapa==="entrega"?"Entregue · fotos finais publicadas"');
 });
});

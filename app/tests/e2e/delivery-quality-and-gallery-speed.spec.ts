import { expect, test } from "@playwright/test";
import fs from "node:fs";
const read=(file:string)=>fs.readFileSync(file,"utf8");

test("o endpoint de download envia apenas arquivos originais",()=>{
 const download=read("app/api/galeria/download/route.ts");
 const signed=read("app/api/fotos/signed/route.ts");
 expect(download).toContain('const caminho = `${base}/${arquivo}`');
 expect(download).not.toContain('tamanho === "web"');
 expect(signed).not.toContain("createGalleryWatermarkUrl");
 expect(signed).toContain("watermarkProtected: false");
});
test("configurações preservam entrega original e permitem marca d’água nas provas",()=>{
 const workspace=read("app/api/projeto/workspace/route.ts");
 const gallery=read("app/api/galeria/workspace/route.ts");
 for (const file of [workspace,gallery]) {
  expect(file).toContain('update.download_tamanho = "original"');
  expect(file).toContain("watermarkUpdate(body)");
 }
 const ui=read("app/dashboard/projetos/[id]/page.tsx");
 expect(ui).toContain("Download de originais");
 expect(ui).not.toContain("Web · 960 px");
 expect(ui).toContain("Proteger prévias com marca-d’água");
 expect(ui).toContain('label="Foto individual"');
 expect(ui).toContain('label="Galeria em ZIP"');
 // PINs previously configured are still enforced by the server.
 expect(read("app/api/fotos/signed/route.ts")).toContain("g.download_pin_hash && !temAcessoDownload");
});
test("navegação usa thumbs progressivas sem baixar originais automaticamente",()=>{
 const viewer=read("app/g/[slug]/page.tsx");
 expect(viewer).toContain("limiteVisiveis");
 expect(viewer).toContain("IntersectionObserver");
 expect(viewer).toContain('rootMargin:"850px 0px"');
 expect(viewer).toContain("fotos.slice(0,limiteVisiveis)");
 expect(viewer).toContain('loading={i<4?"eager":"lazy"}');
 expect(viewer).not.toContain("prepararOriginal(fotos[0].nome)");
 expect(viewer).toContain("gc-photo-progress-preview");
 expect(viewer).toContain("gc-photo-original-pending");
 expect(viewer).toContain('aria-label={statusDownloadAtivo===');
 expect(viewer).toContain('"Baixar foto original"');
});

test("grade usa miniaturas prontas e zoom não rebaixa a resolução da foto aberta",()=>{
 const viewer=read("app/g/[slug]/page.tsx");
 expect(viewer).toContain('src={fonteGrade(f,slug,qualidadeMobile,i)}');
 expect(viewer).not.toContain('qualidadeMobile?urlPreviewGaleria(slug,f.nome,"grade")');
 expect(viewer).toContain("originalSolicitado!==photoKey");
 expect(viewer).toContain("setOriginalSolicitado(photoKey)");
 expect(viewer).toContain("lightboxSources.map");
});

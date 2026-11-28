import { expect, test } from "@playwright/test";
import sharp from "sharp";
import { compositeWatermark } from "../../lib/gallery-watermark-composite";
import { encodeWatermark, readWatermark, watermarkDefault, isProtectedProof, watermarkOpacity, protectedPhotoUrl, watermarkUpdate } from "../../lib/gallery-watermark-config";
import fs from "node:fs";
test("configuração mantém compatibilidade, posição, tamanho e opacidade",()=>{
 const style={...watermarkDefault,tipo:"logo" as const,posicao:"inferior" as const,tamanho:"grande" as const,texto:"Alvor & Co"};
 expect(readWatermark(encodeWatermark(style))).toEqual(style);
 expect(readWatermark("Alvor").texto).toBe("Alvor");
 expect(encodeWatermark({...style,texto:"a".repeat(200)}).length).toBeLessThanOrEqual(80);
 expect(watermarkOpacity(100)).toBe(70);
 expect(watermarkUpdate({})).toEqual({});
 const proof={prova:true,etapa:"prova",watermark_ativo:true};
 expect(isProtectedProof(proof)).toBe(true);
 expect(isProtectedProof({...proof,etapa:"entrega"})).toBe(false);
 expect(isProtectedProof({...proof,entrega_publicada_em:"2026-01-01"})).toBe(false);
 expect(protectedPhotoUrl("g","a&b.jpg")).toContain("arquivo=a%26b.jpg");
});
test("marca de texto e logotipo são incorporados nos pixels sem alterar o original",async()=>{
 const original=await sharp({create:{width:1200,height:800,channels:3,background:"#444444"}}).png().toBuffer();
 const logo=await sharp({create:{width:200,height:80,channels:4,background:"#ffffff"}}).png().toBuffer();
 const style={...watermarkDefault,texto:"ALVOR",posicao:"centro" as const};
 const output=await compositeWatermark(original,style,45,1080,"Alvor");
 const withLogo=await compositeWatermark(original,{...style,tipo:"logo"},45,1080,"Alvor",logo);
 const fallback=await compositeWatermark(original,{...style,tipo:"logo"},45,1080,"Alvor",null);
 for(const img of [output,withLogo,fallback]){
  const meta=await sharp(img).metadata();
  expect(meta.width).toBe(1080);
  expect(meta.format).toBe("jpeg");
  const raw=await sharp(img).raw().toBuffer();
  expect(raw.some(x=>x>85)).toBe(true);
 }
 expect((await sharp(original).metadata()).width).toBe(1200);
});
test("provas protegidas não recebem URLs diretas e o preview confere acesso",()=>{
 const signed=fs.readFileSync("app/api/fotos/signed/route.ts","utf8");
 const preview=fs.readFileSync("app/api/fotos/preview/route.ts","utf8");
 const project=fs.readFileSync("app/api/projeto/publico/route.ts","utf8");
 expect(signed).toContain("!protection.active");
 expect(signed.indexOf("if(protection.active)")).toBeLessThan(signed.indexOf("const assinaturaInicial"));
 expect(preview.indexOf("temAcessoGaleria(req,galeriaId)")).toBeLessThan(preview.indexOf("renderWatermarkedPhoto(db"));
 expect(project).toContain("pastaProtegida");
});

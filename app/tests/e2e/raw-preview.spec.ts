import { allowsRawProof } from "../../lib/raw-preview";
import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import ts from "typescript";

test("RAW local: envia só pixels JPEG e recupera o nome do arquivo", async ({page})=>{
  const script=ts.transpileModule(readFileSync("lib/raw-preview.ts","utf8"),{
    compilerOptions:{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}
  });
  await page.addScriptTag({content:"window.exports={};"+script.outputText});
  const result=await page.evaluate(async()=>{
    const {rawPreview,rawName}= (window as unknown as {exports:typeof import("../../lib/raw-preview")}).exports;
    const canvas=document.createElement("canvas");
    const jpeg=(width:number)=>{
      canvas.width=width;
      canvas.height=width/2;
      return new Promise<Blob>(resolve=>canvas.toBlob(b=>resolve(b!),"image/jpeg"));
    };
    const small=await jpeg(160);
    const full=await jpeg(3200);
    const file=new File([new Uint8Array(4194303),small,full,"PRIVATE-RAW"],"João A_001.CR3");
    const proof=await rawPreview(file);
    const bitmap=await createImageBitmap(proof);
    const width=bitmap.width;
    bitmap.close();
    const bad=await Promise.allSettled([small,full.slice(0,100)].map(blob=>rawPreview(new File([blob],"bad.NEF"))));
    return {width,name:rawName("01234567-abcd-abcd-abcd-123456789012-"+proof.name),type:proof.type,
      leaked:(await proof.text()).includes("PRIVATE-RAW"),errors:bad.filter(x=>x.status==="rejected").length};
  });
  expect(result).toEqual({width:2560,name:"João A_001.CR3",type:"image/jpeg",leaked:false,errors:2});
});

test("RAW apenas em prova aberta com seleção habilitada",()=>{
  expect(allowsRawProof({prova:true,etapa:"prova"})).toBe(true);
  for(const etapa of ["entrega","preparando_entrega","selecao_finalizada",null])
    expect(allowsRawProof({prova:true,etapa})).toBe(false);
  for(const prova of [false,null])
    expect(allowsRawProof({prova,etapa:"prova"})).toBe(false);
});

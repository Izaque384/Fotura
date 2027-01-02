import { test, expect } from "@playwright/test";
import { readFileSync } from "node:fs";
import ts from "typescript";
import { NextRequest, NextResponse } from "next/server";
import * as state from "../../lib/delivery-state";
import * as variant from "../../lib/public-gallery-media-variant";
import * as zip from "../../lib/gallery-zip";
import * as tickets from "../../lib/gallery-zip-ticket";
import { isProtectedProof } from "../../lib/gallery-watermark-config";

test("entrega datada com etapa divergente só autoriza ZIP das finais", async () => {
  const gallery = {
    id: "00000000-0000-4000-8000-000000000001", user_id: "studio",
    etapa: "prova", prova: true, entrega_publicada_em: "2026-12-30T12:00:00Z",
    visivel: true, watermark_ativo: true, download_ativo: true, download_completo: true,
  };
  expect(state.galleryStage(gallery)).toBe("entrega");
  expect(state.isProof({prova:true, etapa:"prova", entregaPublicadaEm:gallery.entrega_publicada_em})).toBe(false);
  const db = {
    from() { return this; }, select() { return this; }, eq() { return this; },
    maybeSingle() { return {data: gallery}; },
  };
  const secret = "x".repeat(40);
  const finals = [{nome:"final.jpg",bytes:12}];
  const services: Record<string, unknown> = {
    server: {NextRequest,NextResponse}, "delivery-state":state,
    "gallery-zip":zip, "gallery-zip-ticket":tickets, "public-gallery-media-variant":variant,
    "supabase-server": {createServiceClient:()=>db},
    "gallery-watermark-policy.server": {galleryWatermark:()=>({active:isProtectedProof(gallery)})},
    "rate-limit": {consumirRateLimit:()=>true}, validation:{uuidValido:()=>true},
    "date-only": {dataCalendarioExpirada:()=>false},
    "gallery-media-catalog": {
      listarCatalogoGaleriaHibrido: (_db:unknown,_owner:string,_id:string,v:string) =>
        ({data:v==="entrega" ? finals : [{nome:"prova.jpg",bytes:42}]}),
    },
  };
  // Isolate the actual Next handler from production credentials and network I/O.
  const route = ts.transpileModule(readFileSync("app/api/galeria/download/route.ts","utf8"), {
    compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022},
  });
  const handlers = {} as {GET:(req:NextRequest)=>Promise<Response>};
  new Function("require","exports","process",route.outputText)(
    (id:string)=>services[id.split("/").pop()!],handlers,
    {env:{FOTURA_ZIP_WORKER_URL:"https://zip.example.org",FOTURA_ZIP_SECRET:secret}},
  );
  const get = (path:string)=>handlers.GET(new NextRequest("https://example.org"+path));
  const plan = "/api/galeria/download?formato=plano&galeria="+gallery.id;
  const response = await get(plan);
  expect(response.status).toBe(200);
  const {url,bytes} = await response.json();
  expect(bytes).toBe(12);
  const redirect = await get(url);
  expect(redirect.status).toBe(303);
  const ticket = new URL(redirect.headers.get("location")!).searchParams.get("ticket")!;
  expect(tickets.verifyZipTicket(ticket,secret)).toMatchObject({
    variant:"entrega",version:zip.galleryZipVersion(gallery.id,"entrega",finals),
  });
  gallery.download_completo=false;
  expect((await get(url)).status).toBe(403);
  gallery.download_completo=true;
  gallery.entrega_publicada_em="";
  expect((await get(plan)).status).toBe(403);
});

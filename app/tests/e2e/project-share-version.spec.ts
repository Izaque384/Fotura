import { expect, test } from "@playwright/test";
import { DEFAULT_SOCIAL_CROP } from "../../lib/project-social-crop";
import { projectShareVersion, nextShareRevision } from "../../lib/project-share-version";
import { versionProjectShareUrl } from "../../lib/project-share-url";
import fs from "node:fs";
test("salvar novo enquadramento muda a versão sem alterar o projeto",()=>{
 const p={capa_galeria_id:"gallery",capa_arquivo:"photo.jpg",abertura_config:{socialPreview:DEFAULT_SOCIAL_CROP}};
 const original=projectShareVersion(p);
 const crop={...DEFAULT_SOCIAL_CROP,y:17};
 const revision=nextShareRevision(p.abertura_config,crop);
 const edited={...p,abertura_config:{socialPreview:crop,socialPreviewRevision:revision}};
 const version=projectShareVersion(edited);
 expect(version).not.toBe(original);
 expect(projectShareVersion(edited)).toBe(version);
 expect(nextShareRevision(edited.abertura_config,crop)).toBe(revision);
 expect(projectShareVersion({...edited,abertura_config:{...edited.abertura_config,ativo:true}})).toBe(version);
 const restored={...p,abertura_config:{socialPreview:DEFAULT_SOCIAL_CROP,socialPreviewRevision:nextShareRevision(edited.abertura_config,DEFAULT_SOCIAL_CROP)}};
 expect(projectShareVersion(restored)).not.toBe(original);
 expect(projectShareVersion({...p,capa_arquivo:"other.jpg"})).not.toBe(original);
});
test("links preservam rota, pasta e parâmetros e não duplicam versão",()=>{
 const v="0123456789abcdef";
 expect(versionProjectShareUrl("https://foturax.com.br/p/projeto",v)).toBe("https://foturax.com.br/p/projeto?preview="+v);
 expect(versionProjectShareUrl("/p/projeto?pasta=123&preview=old#photos",v)).toBe("/p/projeto?pasta=123&preview="+v+"#photos");
 expect(versionProjectShareUrl("/p/projeto",null)).toBe("/p/projeto");
});
test("painel e metadados usam a versão salva, com canonical estável",()=>{
 const workspace=fs.readFileSync("app/api/projeto/workspace/route.ts","utf8");
 const dashboard=fs.readFileSync("app/dashboard/projetos/[id]/page.tsx","utf8");
 const metadata=fs.readFileSync("app/p/[slug]/layout.tsx","utf8");
 expect(workspace).toContain("shareVersion: projectShareVersion(p)");
 expect(workspace).toContain("socialPreviewRevision: nextShareRevision");
 expect(dashboard).toContain("versionProjectShareUrl(canonicalUrl,p.shareVersion)");
 expect(metadata).toContain("versionProjectShareUrl(canonical, preview.shareVersion)");
 expect(metadata).toContain("alternates: { canonical }");
});

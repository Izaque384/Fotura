import type { Page } from "@playwright/test";

// Isolated browser data only. Nothing is written to a database.
export async function mockProjectList(page: Page) {
  const user = {id:"8a000000-0000-4000-8000-000000000001",email:"studio@example.invalid",aud:"authenticated",role:"authenticated",app_metadata:{},user_metadata:{},created_at:"2026-11-01T00:00:00Z"};
  const project = "8a000000-0000-4000-8000-000000000002";
  const gallery = "8a000000-0000-4000-8000-000000000003";
  const now = Math.floor(Date.now()/1000);
  const encode = (v: unknown) => Buffer.from(JSON.stringify(v)).toString("base64url");
  const session = {access_token:encode({alg:"HS256",typ:"JWT"})+"."+encode({sub:user.id,exp:now+3600,role:"authenticated"})+".test",refresh_token:"fixture-only",token_type:"bearer",expires_at:now+3600,expires_in:3600,user};
  const configured = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL || "https://example.supabase.co");
  const authCookie = "sb-"+configured.hostname.split(".")[0]+"-auth-token";
  await page.addInitScript(({key,value}) => {
    document.cookie=key+"="+value+"; path=/; SameSite=Lax";
  },{key:authCookie,value:"base64-"+encode(session)});

  const image = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='640' height='480'%3E%3Crect width='640' height='480' fill='purple'/%3E%3C/svg%3E";
  const profiles = {nome_estudio:"Estúdio E2E",logo_url:null};
  const rows = {
    galeria_projetos:[{id:project,nome:"Ensaio E2E",descricao:"Descrição pesquisável",cliente_id:null,slug:"ensaio",modelo:"ensaio",prova:true,capa_galeria_id:gallery,capa_arquivo:"foto.jpg",criado_em:"2026-11-01T00:00:00Z",atualizado_em:"2026-11-01T00:00:00Z"}],
    galerias:[{id:gallery,titulo:"Galeria E2E",projeto_id:project,cliente_id:null,etapa:"entrega",criado_em:"2026-11-01T00:00:00Z"}],
    clientes:[],selecoes:[],perfis:profiles,
  };
  await page.route(url=>url.origin===configured.origin, async r=>{
    const u=new URL(r.request().url());
    if(u.pathname==="/auth/v1/user") return r.fulfill({json:user});
    const table=u.pathname.split("/").pop() as keyof typeof rows;
    return r.fulfill({json:rows[table]??[]});
  });
  await page.route("**/api/**", async r=>{
    const path=new URL(r.request().url()).pathname;
    if(path==="/api/dashboard/covers") return r.fulfill({json:{covers:{[gallery]:{count:3,url:image,name:"foto.jpg"}}}});
    if(path==="/api/projetos/preview-urls") return r.fulfill({json:{urls:{[`${user.id}/${gallery}/thumbs/foto.jpg`]:image}}});
    return r.fulfill({json:{}});
  });
  return {project};
}

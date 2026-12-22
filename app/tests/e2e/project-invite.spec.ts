import { reserveInvite } from "../../lib/project-invite-limit";
import {test,expect} from "@playwright/test";
import {projectInvite} from "../../lib/project-invite";
import {planoFotura} from "../../lib/billing-plans";
const project={nome:"Ana & João",id:"ab123456-7654-4000-8000-123456789012",slug:"casamento",tem_senha:true};
test("convite usa link do cliente, logo e senha separada",()=>{
 const m=projectInvite(project,"1234567890abcdef",{nome_estudio:"A&B",logo_url:"/api/marca/studio/logo.png"},"https://foturax.com.br");
 expect(m.html).toContain("A&amp;B");
 expect(m.html).toContain("Ana &amp; João");
 expect(m.html).toContain("https://foturax.com.br/api/marca/studio/logo.png");
 expect(m.html).toContain("/p/casamento-ab123456?preview=1234567890abcdef");
 expect(m.html).toContain("utm_source=galeria");
 expect(m.text).toContain("senha separadamente");
 expect(m.html).toContain("Ver minhas fotos");
});
test("convite sem senha ou logo e permissões dos planos",()=>{
 const m=projectInvite({...project,tem_senha:false},"",null,"https://foturax.com.br");
 expect(m.html).not.toMatch(/senha|<img/);
 for(const code of ["gratis","sem_plano"]) expect(planoFotura(code).recursos.envioEmail).toBe(false);
 for(const code of ["essencial","profissional","studio"]) expect(planoFotura(code).recursos.envioEmail).toBe(true);
});


test("intervalo de um minuto, limite por projeto e virada do dia em Brasília", async () => {
  let time = Date.parse("2026-12-22T02:58:00Z");
  const counters = new Map<string,{start:number;count:number}>();
  function send(address: string, id = "project") {
    return reserveInvite(id, address, async args => {
      const key = args.p_scope + args.p_key_hash;
      expect(key).not.toContain("@");
      let bucket = counters.get(key);
      if (!bucket || time - bucket.start >= args.p_window_seconds * 1000) {
        bucket = {start:time,count:0};
        counters.set(key, bucket);
      }
      return {data: ++bucket.count <= args.p_limit, error:null};
    }, new Date(time));
  }
  const attempts = await Promise.all(Array.from({length:7}, () => send("Ana@example.com")));
  expect(attempts.filter(v => v === null)).toHaveLength(1);
  expect(await send("b@example.com")).toBeNull();
  time += 59000;
  expect(await send(" ana@EXAMPLE.com ")).toContain("um minuto");
  time += 1000;
  expect(await send("ana@example.com")).toBeNull();
  const batch = await Promise.all(["c","d","e"].map(a => send(a+"@example.com")));
  expect(batch.filter(v => v === null)).toHaveLength(2);
  expect(batch).toContainEqual(expect.stringContaining("5 tentativas"));
  expect(await send("ana@example.com","other")).toBeNull();
  time += 60000;
  expect(await send("ana@example.com")).toBeNull();
});

test("sem contador disponível o convite não é autorizado", async () => {
  await expect(reserveInvite("p","a@example.com",async()=>({data:null,error:true}))).rejects.toThrow();
});

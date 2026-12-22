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

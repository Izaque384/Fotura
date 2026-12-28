import { expect, test } from "@playwright/test";
import fs from "node:fs";

const foto = (label: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="100%" height="100%" fill="#15152b"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="white" font-size="42">${label}</text></svg>`)}`;

test("cliente seleciona, comenta e finaliza uma prova", async ({ page }) => {
  const salvamentos: Array<{ fotos: string[]; finalizada: boolean; comentarios: Record<string, string> }> = [];

  await page.route("**/api/galeria/publica**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: "Ensaio E2E",
          capa: null,
          prova: true,
          etapa: "prova",
          entregaPublicadaEm: null,
          limite: 2,
          prazo: null,
          linkAte: null,
          temSenha: false,
          desbloqueada: true,
          linkExpirado: false,
          downloadAtivo: true,
          downloadIndividual: true,
          downloadCompleto: true,
          downloadTamanho: "original",
          downloadPinNecessario: false,
          watermarkAtivo: false,
          watermarkTexto: null,
          watermarkOpacidade: 22,
          assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
        selecao: null,
        listas: [],
      }),
    });
  });

  await page.route("**/api/fotos/signed**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        fotos: [
          { nome: "foto-1.jpg", url: foto("Foto 1"), thumb: foto("Foto 1") },
          { nome: "foto-2.jpg", url: foto("Foto 2"), thumb: foto("Foto 2") },
        ],
        capaUrl: null,
      }),
    });
  });

  await page.route("**/api/fotos/preview?**", route => {
    const name=new URL(route.request().url()).searchParams.get("arquivo");
    return route.fulfill({contentType:"image/svg+xml",body:decodeURIComponent(foto(name||"Foto").split(",")[1])});
  });
  await page.route("**/api/analytics/event", route=>route.fulfill({json:{ok:true}}));

  await page.route("**/api/galeria/selecao", async (route) => {
    const body = route.request().postDataJSON() as { fotos: string[]; finalizada: boolean; comentarios: Record<string, string> };
    salvamentos.push(body);
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.goto("/g/00000000-0000-4000-8000-000000000001", { waitUntil: "domcontentloaded" });
  await expect(page.getByRole("heading", { name: "Ensaio E2E" })).toBeVisible();
  await expect(page.getByText("2 fotos")).toBeVisible();
  await expect(page.locator(".gc-grid .gc-card")).toHaveCount(2);
  await expect(page.locator(".gc-grid-img").first()).toHaveAttribute("loading", "eager");

  const cards = page.locator(".gc-card");
  await cards.nth(0).getByRole("button", { name: "Selecionar foto 01", exact: true }).click();
  await expect(page.getByText("1 de 2 incluídas")).toBeVisible();

  await cards.nth(0).locator("img").click();
  await page.getByRole("button",{name:"Comentar"}).click();
  await page.getByLabel("Comentário da foto").fill("Minha favorita");
  await page.getByRole("button", { name: "Concluir comentário" }).click();
  await expect(page.getByRole("button",{name:"Editar comentário"})).toBeVisible();
  await page.getByRole("button",{name:"Fechar foto"}).click();
  await expect(page.locator(".gc-lightbox")).toHaveCount(0);

  await cards.nth(1).getByRole("button", { name: "Selecionar foto 02", exact: true }).click();
  await expect(page.getByText("2 de 2 incluídas")).toBeVisible();

  await page.getByRole("button", { name: "Revisar seleção" }).click();
  const confirmacao = page.getByRole("dialog",{name:"Revise sua seleção"});
  await expect(confirmacao.getByText("Minha favorita")).toBeVisible();
  await expect(confirmacao.getByRole("heading", { name: "Revise sua seleção" })).toBeVisible();
  await confirmacao.getByRole("button", { name: "Finalizar seleção" }).click();

  await expect(page.getByText("Seleção enviada — 2 fotos")).toBeVisible();
  await expect.poll(() => salvamentos.at(-1)?.finalizada).toBe(true);
  expect(salvamentos.at(-1)?.fotos).toEqual(["foto-1.jpg", "foto-2.jpg"]);
  expect(salvamentos.at(-1)?.comentarios["foto-1.jpg"]).toBe("Minha favorita");
});

test("galeria com entrega publicada não mostra seleção nem comentários, mesmo com flag prova antiga", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Ensaio entregue", capa: null, prova: true, etapa: "entrega",
        entregaPublicadaEm: "2026-11-15T13:56:18Z",
        limite: 28, prazo: null, linkAte: null, temSenha: false,
        desbloqueada: true, linkExpirado: false, vendaExtrasAtiva: false,
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true,
        downloadTamanho: "original", downloadPinNecessario: false,
        watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22,
        assistenteAtivo: true,
      },
      perfil: { nome: "Estúdio Fotura", logo: null, cor: "#17162a" },
      selecao: { fotos: ["prova-1.jpg", "prova-2.jpg"], finalizada: true,
        comentarios: { "final-1.jpg": "Comentário anterior" } },
    }),
  }));
  await page.route("**/api/fotos/signed**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ fotos: [
      { nome: "final-1.jpg", url: foto("Final 1"), thumb: foto("Final 1") },
      { nome: "final-2.jpg", url: foto("Final 2"), thumb: foto("Final 2") },
    ], capaUrl: null }),
  }));
  const selectionRequests: string[] = [];
  await page.route("**/api/galeria/selecao", route => {
    selectionRequests.push(route.request().method());
    return route.fulfill({ status: 403, body: "{}" });
  });
  await page.route("**/api/analytics/event", route => route.fulfill({ status: 200, body: "{}" }));
  await page.goto("/g/00000000-0000-4000-8000-000000000001");

  await expect(page.getByText("2 fotos")).toBeVisible();
  await expect(page.locator(".gc-grid-img")).toHaveCount(2);
  await expect(page.locator(".gc-card [aria-pressed]")).toHaveCount(0);
  await expect(page.locator(".gc-card.sel")).toHaveCount(0);
  await expect(page.locator(".gc-comment")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Finalizar seleção" })).toHaveCount(0);
  await expect(page.getByText(/Seleção enviada/)).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: "Guia rápido de seleção de fotos" })).toHaveCount(0);

  await page.locator(".gc-grid-img").first().click();
  await expect(page.locator(".gc-lightbox")).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar foto original" })).toBeVisible();
  await expect(page.getByRole("button",{name:"Comentar"})).toHaveCount(0);
  await expect(page.getByLabel("Comentário da foto")).toHaveCount(0);
  await expect.poll(() => selectionRequests.length).toBe(0);
});

test("API de entrega nunca reabre prova nem expõe seleção anterior", () => {
  const api = fs.readFileSync("app/api/galeria/publica/route.ts", "utf8");
  const writes = fs.readFileSync("app/api/galeria/selecao/route.ts", "utf8");
  const workspace = fs.readFileSync("app/api/projeto/workspace/route.ts", "utf8");
  expect(api).toContain('g.etapa !== "entrega" && !g.entrega_publicada_em');
  expect(api).toContain("prova: emProva");
  expect(api).toContain("emProva && desbloqueada && !linkExpirado");
  expect(writes).toContain('g.etapa === "entrega" || g.entrega_publicada_em');
  expect(workspace).toContain('.neq("etapa","entrega").is("entrega_publicada_em",null)');
  expect(workspace).toContain('const { prova: provaAtualizada, ...camposCompartilhados } = atualizarPastas');
});

test("guia de seleção tem dois passos e coração em botão circular no celular", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Prova guiada", publicRef: "prova-guiada", capa: null, prova: true, etapa: "prova",
        limite: 0, prazo: null, linkAte: null, temSenha: false, desbloqueada: true, linkExpirado: false,
        downloadAtivo: false, downloadIndividual: false, downloadCompleto: false,
        watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: true,
      },
      perfil: { nome: "Estúdio Teste", logo: null, cor: "#25213c" }, selecao: null,
    }),
  }));
  await page.route("**/api/fotos/signed**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ fotos: [
      { nome: "foto-1.jpg", url: foto("Foto 1"), thumb: foto("Foto 1") },
      { nome: "foto-2.jpg", url: foto("Foto 2"), thumb: foto("Foto 2") },
    ], capaUrl: null }),
  }));
  await page.route("**/api/analytics/event", route => route.fulfill({ status: 200, body: "{}" }));
  await page.goto("/g/00000000-0000-4000-8000-000000000001");

  const guide = page.getByRole("dialog", { name: "Guia rápido de seleção de fotos" });
  await expect(guide).toBeVisible();
  await expect(guide.getByText("PASSO 1 DE 2")).toBeVisible();
  await expect(guide.getByText("Escolha suas fotos favoritas")).toBeVisible();
  await guide.getByRole("button", { name: /Próximo/ }).click();
  await expect(guide.getByText("PASSO 2 DE 2")).toBeVisible();
  await expect(guide.getByText("Amplie e comente")).toBeVisible();
  await guide.getByRole("button", { name: /Concluir/ }).click();
  await expect(guide).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Abrir guia de seleção em duas etapas" })).toHaveCount(0);
  await expect(page.locator(".gc-hint")).toHaveCount(0);

  const check = page.locator(".gc-card [aria-pressed]").first();
  const rect = await check.boundingBox();
  expect(rect).not.toBeNull();
  expect(Math.abs(rect!.width - rect!.height)).toBeLessThan(1);
  expect(rect!.width).toBeGreaterThanOrEqual(44);

  // Navigate through the stable gallery ID: a publicRef rewrite in this mock has no resolver.
  await page.goto("/g/00000000-0000-4000-8000-000000000001");
  await expect(page.locator(".gc-card [aria-pressed]").first()).toBeVisible();
  await expect(guide).toHaveCount(0);
});

test("lightbox exibe a prévia imediatamente e troca pelo original após carregar", async ({ page }) => {
  let originaisSolicitados = 0;
  let liberarOriginal!: () => void;
  const assinaturaAguardada = new Promise<void>(resolve => { liberarOriginal = resolve; });
  await page.route("**/api/galeria/publica**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: "Entrega em alta",
          capa: null,
          prova: false,
          limite: 0,
          prazo: null,
          linkAte: null,
          temSenha: false,
          desbloqueada: true,
          linkExpirado: false,
          downloadAtivo: true,
          downloadIndividual: true,
          downloadCompleto: true,
          downloadTamanho: "original",
          downloadPinNecessario: false,
          watermarkAtivo: false,
          watermarkTexto: null,
          watermarkOpacidade: 22,
          assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
        selecao: null,
        listas: [],
      }),
    });
  });

  await page.route("**/api/fotos/signed**", async (route) => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("arquivo")) {
      originaisSolicitados++;
      await assinaturaAguardada;
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({ nome: "foto.jpg", url: foto("Original em alta") }),
      });
      return;
    }
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        fotos: [{ nome: "foto.jpg", url: foto("Miniatura"), thumb: foto("Miniatura") }],
        capaUrl: null,
      }),
    });
  });

  await page.goto("/g/00000000-0000-4000-8000-000000000002");
  await expect(page.locator(".gc-grid-img")).toHaveAttribute("src", foto("Miniatura"));
  // O primeiro carregamento recebe apenas miniaturas, não arquivos pesados.
  await expect(page.locator(".gc-grid-img")).toBeVisible();
  expect(originaisSolicitados).toBe(0);
  await page.locator(".gc-card img").click();
  await expect(page.getByRole("dialog", { name: "Foto 1 de 1" })).toBeVisible();
  await expect(page.locator(".gc-photo-progress-preview")).toHaveAttribute("src", foto("Miniatura"));
  // A imagem prévia fica visível, sem mensagens ou instruções sobrepostas.
  await expect(page.getByRole("status", { name: "Carregando fotografia original" })).toHaveCount(1);
  await expect(page.getByText("Preparando qualidade original…")).toHaveCount(0);
  await expect(page.getByText(/Para navegar|Esc para fechar|Deslize para ver outras fotos/)).toHaveCount(0);
  await expect(page.locator(".gc-lightbox-hint, .gc-photo-original-loading")).toHaveCount(0);
  await expect.poll(() => originaisSolicitados).toBe(1);
  liberarOriginal();
  await expect(page.locator(".gc-photo-original")).toHaveAttribute("src", /Original%20em%20alta/, { timeout: 5000 });
  await expect(page.locator(".gc-photo-progress-preview")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Carregar foto em alta resolução" })).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Baixar foto original" })).toBeVisible();
});

test("configuração legada web continua oferecendo somente original", async ({ page }) => {
  let originaisSolicitados = 0;
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Entrega econômica", capa: null, prova: false, limite: 0, prazo: null, linkAte: null,
        temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "entrega",
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "web",
        downloadPinNecessario: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false,
      },
      perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" }, selecao: null, listas: [],
    }),
  }));
  await page.route("**/api/fotos/signed**", async route => {
    const url = new URL(route.request().url());
    if (url.searchParams.get("arquivo")) {
      originaisSolicitados++;
      await route.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ nome: "foto.jpg", url: foto("Original") }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ fotos: [{ nome: "foto.jpg", url: foto("Miniatura"), thumb: foto("Miniatura") }], capaUrl: null }) });
  });
  await page.goto("/g/00000000-0000-4000-8000-000000000012");
  await expect(page.locator(".gc-grid-img")).toBeVisible();
  expect(originaisSolicitados).toBe(0);
  await page.locator(".gc-card img").click();
  await expect(page.locator(".gc-photo-original")).toHaveAttribute("src", /Original/);
  await expect(page.getByRole("button", { name: "Baixar foto original" })).toBeVisible();
});

test("pré-aquecimento respeita PIN e nunca libera original protegido", async ({ page }) => {
  let chamadasOriginal = 0;
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: { titulo: "Galeria PIN", capa: null, prova: false, etapa: "entrega", limite: 0,
        prazo: null, linkAte: null, temSenha: false, desbloqueada: true, linkExpirado: false,
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true,
        downloadTamanho: "original", downloadPinNecessario: true,
        watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false },
      perfil: {nome:"Estúdio",logo:null,cor:"#14101e"}, selecao:null, listas:[],
    }),
  }));
  await page.route("**/api/fotos/signed**", route => {
    if(new URL(route.request().url()).searchParams.has("arquivo")) chamadasOriginal++;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({fotos:[{nome:"foto.jpg",url:foto("Miniatura"),thumb:foto("Miniatura")}],capaUrl:null}),
    });
  });
  await page.goto("/g/00000000-0000-4000-8000-000000000045");
  await expect(page.locator(".gc-grid-img")).toHaveCount(1);
  await page.locator(".gc-grid-img").hover();
  await page.waitForTimeout(850);
  expect(chamadasOriginal).toBe(0);
});

test("galeria pequena prepara assinaturas em lote e abre a quinta foto original sem nova assinatura", async ({ page }) => {
  const nomes=Array.from({length:6},(_,i)=>`foto-${i+1}.jpg`);
  let lotes=0;
  const assinaturasAvulsas:string[]=[];
  await page.route("**/api/galeria/publica**", route=>route.fulfill({
    status:200,contentType:"application/json",
    body:JSON.stringify({
      galeria:{titulo:"Festa",capa:null,prova:false,etapa:"entrega",limite:0,prazo:null,
        linkAte:null,temSenha:false,desbloqueada:true,linkExpirado:false,downloadAtivo:true,
        downloadIndividual:true,downloadCompleto:true,downloadTamanho:"original",
        downloadPinNecessario:false,watermarkAtivo:false,watermarkTexto:null,
        watermarkOpacidade:22,assistenteAtivo:false},
      perfil:{nome:"Estúdio Teste",logo:null,cor:"#111111"},selecao:null,listas:[],
    }),
  }));
  await page.route("**/api/fotos/signed**", route=>{
    const q=new URL(route.request().url()).searchParams;
    if(q.get("modo")==="originais"){
      lotes++;
      return route.fulfill({status:200,contentType:"application/json",
        body:JSON.stringify({modo:"originais",fotos:nomes.map((nome,i)=>({
          nome,url:foto(`Original ${i+1}`),thumb:foto(`Original ${i+1}`),
        }))})});
    }
    if(q.has("arquivo")){
      const nome=q.get("arquivo")!;
      assinaturasAvulsas.push(nome);
      return route.fulfill({status:200,contentType:"application/json",
        body:JSON.stringify({nome,url:foto("Original avulso")})});
    }
    return route.fulfill({status:200,contentType:"application/json",
      body:JSON.stringify({fotos:nomes.map((nome,i)=>({
        nome,url:foto(`Miniatura ${i+1}`),thumb:foto(`Miniatura ${i+1}`),
      })),capaUrl:null})});
  });
  await page.goto("/g/00000000-0000-4000-8000-000000000057");
  await expect(page.locator(".gc-grid-img")).toHaveCount(6);
  await expect.poll(()=>lotes).toBe(1);
  await page.locator('.gc-grid-img[src*="Miniatura%205"]').click();
  await expect(page.getByRole("dialog",{name:"Foto 5 de 6"})).toBeVisible();
  await expect(page.locator(".gc-photo-original")).toHaveAttribute("src",/Original%205/);
  expect(assinaturasAvulsas).not.toContain("foto-5.jpg");
  await expect(page.locator(".gc-photo-progress-preview")).toHaveCount(0);
});

test("galeria de prova não solicita originais antes da entrega", async ({ page }) => {
  let originaisSolicitados = 0;
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Prova protegida", capa: null, prova: true, etapa: "prova", limite: 0,
        prazo: null, linkAte: null, temSenha: false, desbloqueada: true, linkExpirado: false,
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true,
        downloadTamanho: "original", downloadPinNecessario: false,
        watermarkAtivo: true, watermarkTexto: "Estúdio", watermarkOpacidade: 22, assistenteAtivo: false,
      },
      perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" }, selecao: null, listas: [],
    }),
  }));
  await page.route("**/api/fotos/signed**", async route => {
    if (new URL(route.request().url()).searchParams.has("arquivo")) originaisSolicitados++;
    await route.fulfill({ status: 200, contentType: "application/json",
      body: JSON.stringify({ fotos: [{ nome: "prova.jpg", url: foto("Prévia"), thumb: foto("Prévia") }], capaUrl: null }) });
  });
  await page.goto("/g/00000000-0000-4000-8000-000000000013");
  await page.route("**/api/fotos/preview?**", route => route.fulfill({
    status: 200, contentType: "image/svg+xml",
    body: decodeURIComponent(foto("Prévia HD").split(",")[1]),
  }));
  await page.locator(".gc-card img").click();
  await expect(page.locator(".gc-photo-original")).toHaveAttribute("src", /\/api\/fotos\/preview\?/);
  await expect(page.getByRole("button", { name: "Baixar foto original" })).toHaveCount(0);
  expect(originaisSolicitados).toBe(0);
});

test("senha incorreta não libera a galeria e senha correta libera", async ({ page }) => {
  let desbloqueada = false;

  await page.route("**/api/galeria/publica**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: "Galeria protegida E2E",
          capa: null,
          prova: false,
          limite: 0,
          prazo: null,
          linkAte: null,
          temSenha: true,
          desbloqueada,
          linkExpirado: false,
          downloadAtivo: true,
          downloadIndividual: true,
          downloadCompleto: true,
          downloadTamanho: "original",
          downloadPinNecessario: false,
          watermarkAtivo: false,
          watermarkTexto: null,
          watermarkOpacidade: 22,
          assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
        selecao: null,
        listas: [],
      }),
    });
  });

  await page.route("**/api/galeria/acesso", async (route) => {
    const body = route.request().postDataJSON() as { senha: string };
    if (body.senha !== "correta123") {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "Senha incorreta." }) });
      return;
    }
    desbloqueada = true;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.route("**/api/fotos/signed**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({ fotos: [{ nome: "foto.jpg", url: foto("Liberada"), thumb: foto("Liberada") }], capaUrl: null }),
    });
  });

  await page.goto("/g/00000000-0000-4000-8000-000000000003");
  await expect(page.getByRole("heading", { name: "Galeria protegida E2E", exact:true })).toBeVisible();

  await expect(page.getByText("Estúdio Teste",{exact:true})).toBeVisible();
  const senha = page.getByLabel("Senha",{exact:true});
  await expect(senha).toHaveAttribute("type","password");
  await page.getByRole("button",{name:"Mostrar senha"}).click();
  await expect(senha).toHaveAttribute("type","text");
  await page.getByRole("button",{name:"Ocultar senha"}).click();
  await expect(senha).toHaveAttribute("type","password");
  await expect(page.locator(".ft-access h1")).toHaveCSS("font-family",/Georgia/);
  await senha.focus();
  await expect(senha).toHaveCSS("outline-style","none");
  await expect(page.locator(".ft-password")).toHaveCSS("outline-style","solid");
  await senha.fill("errada");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page.locator("form").getByRole("alert")).toContainText("Senha incorreta. Tente novamente.");
  await expect(senha).toHaveAttribute("aria-invalid","true");

  await senha.fill("correta123");
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(senha).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Galeria protegida E2E" })).toBeVisible();
  await expect(page.getByText("1 foto")).toBeVisible();
});

test("link expirado mostra estado bloqueado", async ({ page }) => {
  await page.route("**/api/galeria/publica**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: "Galeria expirada",
          capa: null,
          prova: true,
          limite: 0,
          prazo: null,
          linkAte: "2020-01-01",
          temSenha: false,
          desbloqueada: true,
          linkExpirado: true,
          downloadAtivo: true,
          downloadIndividual: true,
          downloadCompleto: true,
          downloadTamanho: "original",
          downloadPinNecessario: false,
          watermarkAtivo: false,
          watermarkTexto: null,
          watermarkOpacidade: 22,
          assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
        selecao: null,
        listas: [],
      }),
    });
  });

  await page.goto("/g/00000000-0000-4000-8000-000000000004");
  await expect(page.getByRole("heading", { name: "Este link expirou" })).toBeVisible();
  await expect(page.getByText("O prazo de acesso a esta galeria terminou.")).toBeVisible();
});


test("galeria pública não exibe listas auxiliares ao cliente", async ({ page }) => {
  await page.route("**/api/galeria/publica**", async (route) => {
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: "Seleção E2E", capa: null, prova: true, limite: 5, prazo: null, linkAte: null,
          temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "prova",
          downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "original",
          downloadPinNecessario: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
        selecao: null,
        listas: [{ id: "10000000-0000-4000-8000-000000000001", nome: "Álbum", fotos: [], comentarios: {}, finalizada: false }],
      }),
    });
  });
  await page.route("**/api/fotos/signed**", async (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ fotos: [{ nome: "foto.jpg", url: foto("Foto"), thumb: foto("Foto") }], capaUrl: null }),
  }));

  await page.goto("/g/00000000-0000-4000-8000-000000000006");
  await expect(page.getByText("Lista de favoritos")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "+ Nova lista" })).toHaveCount(0);
  await expect(page.locator(".gc-listbar")).toHaveCount(0);
  await expect(page.locator(".gc-card").getByRole("button", { name: "Selecionar" })).toBeVisible();
});

test("download protegido pede PIN e retoma após validação", async ({ page }) => {
  await page.route("**/api/galeria/publica**", async (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Entrega com PIN", capa: null, prova: false, limite: 0, prazo: null, linkAte: null,
        temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "entrega",
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "original",
        downloadPinNecessario: true, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false,
      },
      perfil: { nome: "Estúdio Teste", logo: null, cor: "#0b0b1a" },
      selecao: null, listas: [],
    }),
  }));
  await page.route("**/api/fotos/signed**", async (route) => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ fotos: [{ nome: "foto.jpg", url: foto("Foto"), thumb: foto("Foto") }], capaUrl: null }),
  }));
  let liberado = false;
  await page.route("**/api/galeria/download?**", async (route) => {
    if (!liberado) {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "PIN necessário.", pinNecessario: true }) });
      return;
    }
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ url: foto("Download"), nome: "foto.jpg" }) });
  });
  await page.route("**/api/galeria/download-pin", async (route) => {
    const body = route.request().postDataJSON() as { pin: string };
    if (body.pin !== "4827") {
      await route.fulfill({ status: 401, contentType: "application/json", body: JSON.stringify({ error: "PIN incorreto." }) });
      return;
    }
    liberado = true;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });

  await page.goto("/g/00000000-0000-4000-8000-000000000007");
  await page.locator(".gc-card img").click();
  await page.getByRole("button", { name: "Baixar foto original" }).click();
  await expect(page.getByRole("heading", { name: "PIN para download" })).toBeVisible();
  await page.getByPlaceholder("PIN").fill("4827");
  await page.getByRole("button", { name: "Liberar download" }).click();
  await expect(page.getByRole("heading", { name: "PIN para download" })).toHaveCount(0);
});


test("watermark endpoint rejeita token inválido sem tocar no Storage", async ({ request }) => {
  const response = await request.get("/api/fotos/watermark?token=bad");
  expect(response.status()).toBe(401);
  await expect(response.json()).resolves.toMatchObject({ error: "Prévia inválida." });
});


test("fotos começam a carregar enquanto os dados da galeria estão pendentes", async ({ page }) => {
  let liberar!: () => void;
  const espera = new Promise<void>(resolve => { liberar = resolve; });
  let fotosSolicitadas = false;
  await page.route("**/api/galeria/resolve**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ id: "00000000-0000-4000-8000-000000000001" }),
  }));
  await page.route("**/api/galeria/publica**", async route => {
    await espera;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      galeria: { titulo: "Galeria paralela", prova: true, limite: 0, desbloqueada: true, linkExpirado: false },
      perfil: { nome: "Estúdio", logo: null, cor: null }, selecao: null,
    }) });
  });
  await page.route("**/api/fotos/signed**", async route => {
    fotosSolicitadas = true;
    await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      fotos: [{ nome: "foto.jpg", url: foto("Original"), thumb: foto("Prévia") }], capaUrl: null,
    }) });
  });
  await page.goto("/g/00000000-0000-4000-8000-000000000001");
  try { await expect.poll(() => fotosSolicitadas).toBe(true); }
  finally { liberar(); }
  await expect(page.getByRole("heading", { name: "Galeria paralela" })).toBeVisible();
  await expect(page.locator(".gc-grid-img")).toHaveAttribute("src", foto("Prévia"));
});


for (const width of [390, 1440]) {
  test(`logo fica na faixa branca e hero global do projeto prevalece (${width}px)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    const pastaId = "00000000-0000-4000-8000-000000000001";
    await page.route("**/api/projeto/publico**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      projeto: { id: "00000000-0000-4000-8000-000000000002", nome: "Casamento", publicRef: "casamento", capaUrl: foto("Projeto"), desbloqueado: true },
      perfil: { nome: "Alvor Fotografia", logo: foto("Logo"), cor: null },
      pastas: [{ id: pastaId, titulo: "Entrada da Noiva", ordem: 0, etapa: "entrega", thumbnailUrl: foto("Pasta") }],
    }) }));
    await page.route("**/api/galeria/publica**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      galeria: { titulo: "Entrada da Noiva", capa: "capa.jpg", prova: false, desbloqueada: true, linkExpirado: false },
      perfil: { nome: "Alvor Fotografia", logo: foto("Logo"), cor: null }, selecao: null,
    }) }));
    await page.route("**/api/fotos/signed**", route => route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({
      fotos: [{ nome: "capa.jpg", url: foto("Original"), thumb: foto("Pasta") }], capaUrl: foto("Pasta"),
    }) }));
    await page.route("**/api/analytics/event", route => route.fulfill({ status: 200, body: "{}" }));
    await page.goto(`/p/casamento?pasta=${pastaId}`);
    await expect(page.locator(".gc-album-logo img")).toBeVisible({timeout:15000});
    await expect(page.locator(".ft-cover img")).toHaveCount(0);
    await expect(page.getByRole("combobox", { name: "Trocar galeria" })).toHaveValue(pastaId);
    await expect(page.locator(".ft-cover-bg")).toHaveAttribute("style", /Projeto/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.screenshot({ path: `/tmp/fotura-cover-strip-${width}.png`, fullPage: false });
  });
}


test("trocar de pasta reutiliza a grade assinada já carregada na sessão", async ({ page }) => {
  const projetoId = "33333333-3333-4333-8333-333333333333";
  const pastaA = "11111111-1111-4111-8111-111111111111";
  const pastaB = "22222222-2222-4222-8222-222222222222";
  const chamadas: Record<string, number> = {};

  await page.route("**/api/projeto/publico**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      projeto: { id: projetoId, nome: "Projeto Cache", descricao: null, publicRef: "projeto-cache", capaUrl: null, temSenha: false, desbloqueado: true, linkExpirado: false },
      perfil: { nome: "Estúdio Cache", logo: null, cor: "#25213c" },
      pastas: [
        { id: pastaA, titulo: "Pasta A", ordem: 0, etapa: "entrega", thumbnailUrl: foto("A") },
        { id: pastaB, titulo: "Pasta B", ordem: 1, etapa: "entrega", thumbnailUrl: foto("B") },
      ],
    }),
  }));
  await page.route("**/api/galeria/publica**", route => {
    const id = new URL(route.request().url()).searchParams.get("galeria")!;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({
        galeria: {
          titulo: id === pastaA ? "Pasta A" : "Pasta B", capa: null, prova: false, limite: 0, prazo: null, linkAte: null,
          temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "entrega",
          downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "original",
          downloadPinNecessario: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false,
        },
        perfil: { nome: "Estúdio Cache", logo: null, cor: "#25213c" }, selecao: null,
      }),
    });
  });
  await page.route("**/api/fotos/signed**", route => {
    const url = new URL(route.request().url());
    const id = url.searchParams.get("galeria")!;
    if (url.searchParams.get("modo") === "grade") chamadas[id] = (chamadas[id] ?? 0) + 1;
    return route.fulfill({
      status: 200, contentType: "application/json",
      body: JSON.stringify({ fotos: [{ nome: id + ".jpg", url: foto(id), thumb: foto(id), largura: 1200, altura: 800 }], capaUrl: null }),
    });
  });
  await page.route("**/api/analytics/event", route => route.fulfill({ status: 200, body: "{}" }));

  await page.goto(`/p/projeto-cache?pasta=${pastaA}`);
  const seletor = page.getByRole("combobox", { name: "Trocar galeria" });
  await expect(seletor).toHaveValue(pastaA);
  await seletor.selectOption(pastaB);
  await expect(seletor).toHaveValue(pastaB);
  await seletor.selectOption(pastaA);
  await expect(seletor).toHaveValue(pastaA);
  await expect.poll(() => chamadas[pastaA]).toBe(1);
  await expect.poll(() => chamadas[pastaB]).toBe(1);
});

test("tutorial do projeto ensina apenas seletor e download em lote", async ({ page }) => {
  const projetoId = "44444444-4444-4444-8444-444444444444";
  const pasta = "55555555-5555-4555-8555-555555555555";

  await page.route("**/api/projeto/publico**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      projeto: { id: projetoId, nome: "Projeto Tutorial", descricao: null, publicRef: "projeto-tutorial", capaUrl: null, temSenha: false, desbloqueado: true, linkExpirado: false },
      perfil: { nome: "Estúdio Tutorial", logo: null, cor: "#25213c" },
      pastas: [{ id: pasta, titulo: "Galeria Única", ordem: 0, etapa: "entrega", thumbnailUrl: foto("Capa") }],
    }),
  }));
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Galeria Única", capa: null, prova: false, limite: 0, prazo: null, linkAte: null,
        temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "entrega",
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "original",
        downloadPinNecessario: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: true,
      },
      perfil: { nome: "Estúdio Tutorial", logo: null, cor: "#25213c" }, selecao: null,
    }),
  }));
  await page.route("**/api/fotos/signed**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({ fotos: [{ nome: "foto.jpg", url: foto("Foto"), thumb: foto("Foto"), largura: 1200, altura: 800 }], capaUrl: null }),
  }));
  await page.route("**/api/analytics/event", route => route.fulfill({ status: 200, body: "{}" }));

  await page.goto(`/p/projeto-tutorial?pasta=${pasta}`);
  const tutorial = page.getByRole("dialog", { name: "Tutorial rápido" });
  await expect(tutorial).toBeVisible();
  await expect(tutorial.getByText("Troque de galeria aqui")).toBeVisible();
  await tutorial.getByRole("button", { name: /Próximo/ }).click();
  await expect(tutorial.getByText("Baixe a galeria inteira")).toBeVisible();
  await expect(page.getByRole("button", { name: "Baixar todas" })).toBeVisible();
  await tutorial.getByRole("button", { name: /Concluir/ }).click();
  await expect(tutorial).toHaveCount(0);
});

test("grade mantém todas as fotos na ordem, sem células vazias, inclusive na última linha", async ({ page }) => {
  await page.route("**/api/galeria/publica**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      galeria: {
        titulo: "Masonry", capa: null, prova: false, limite: 0, prazo: null, linkAte: null,
        temSenha: false, desbloqueada: true, linkExpirado: false, etapa: "entrega",
        downloadAtivo: true, downloadIndividual: true, downloadCompleto: true, downloadTamanho: "original",
        downloadPinNecessario: false, watermarkAtivo: false, watermarkTexto: null, watermarkOpacidade: 22, assistenteAtivo: false,
      },
      perfil: { nome: "Estúdio", logo: null, cor: "#25213c" }, selecao: null,
    }),
  }));
  await page.route("**/api/fotos/signed**", route => route.fulfill({
    status: 200, contentType: "application/json",
    body: JSON.stringify({
      fotos: Array.from({ length: 9 }, (_, i) => ({
        nome: `foto-${i}.jpg`, url: foto(`Foto ${i}`), thumb: foto(`Foto ${i}`),
        largura: i % 3 === 0 ? 800 : 1200, altura: i % 3 === 0 ? 1200 : 800,
      })),
      capaUrl: null,
    }),
  }));

  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/g/66666666-6666-4666-8666-666666666666");
  const cards=page.locator(".gc-grid .gc-card");
  await expect(cards).toHaveCount(9);
  await expect(page.locator(".gc-row")).toHaveCount(3);
  await expect(page.locator(".gc-row").last().locator(".gc-card")).toHaveCount(1);
  for(let i=0;i<9;i++) await expect(cards.nth(i).getByRole("button",{name:`Ampliar foto ${String(i+1).padStart(2,"0")}`})).toBeVisible();
});


test("falha na assinatura não simula galeria vazia e permite recuperar 178 fotos", async ({ page }) => {
  let fail = true;
  const thumb = foto("Prévia");
  await page.route("**/api/galeria/publica**", r => r.fulfill({json:{
    galeria:{titulo:"Galeria grande",prova:true,etapa:"prova",limite:0,temSenha:false,desbloqueada:true,linkExpirado:false,downloadAtivo:false,assistenteAtivo:false},
    perfil:{nome:"Estúdio",logo:null,cor:"#111222"},selecao:null
  }}));
  await page.route("**/api/fotos/signed**", r => fail
    ? r.fulfill({status:503,json:{error:"indisponível"}})
    : r.fulfill({json:{fotos:Array.from({length:178},(_,i)=>({nome:"foto-"+i+".jpg",url:thumb,thumb,largura:640,altura:480})),capaUrl:null}}));
  await page.goto("/g/00000000-0000-4000-8000-000000000001");
  await expect(page.getByText("Não foi possível carregar as fotos.")).toBeVisible();
  await expect(page.getByText("Esta galeria ainda não tem fotos.")).toHaveCount(0);
  fail = false;
  await page.getByRole("button",{name:"Tentar novamente"}).click();
  await expect(page.getByText("178 fotos")).toBeVisible();
  await expect(page.locator(".gc-grid-img").first()).toBeVisible();
});

test("lightbox mobile usa prévia HD do original grande e recupera original ao ampliar",async({page})=>{
 await page.setViewportSize({width:390,height:844});
 let original=0;let previews=0;let grades=0;
 const jpg=(label:string)=>"data:image/svg+xml,"+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1067"><rect width="1600" height="1067" fill="gray"/><text x="20" y="30">'+label+'</text></svg>');
 await page.route("**/api/galeria/publica?**",r=>r.fulfill({json:{galeria:{titulo:"Entrega",prova:false,etapa:"entrega",desbloqueada:true,linkExpirado:false,downloadAtivo:true,downloadIndividual:true,downloadPinNecessario:false,watermarkAtivo:false,assistenteAtivo:false},perfil:{nome:"Estúdio"},selecao:null}}));
 await page.route("**/api/fotos/signed?**",r=>{if(new URL(r.request().url()).searchParams.has("arquivo")){original++;return r.fulfill({json:{url:jpg("Original")}})}return r.fulfill({json:{fotos:[{nome:"foto.jpg",url:jpg("Thumb"),thumb:jpg("Thumb"),largura:5294,altura:3529}],capaUrl:null}})});
 await page.route("**/api/fotos/preview?**",r=>{if(new URL(r.request().url()).searchParams.get("modo")==="lightbox")previews++;else grades++;return r.fulfill({contentType:"image/svg+xml",body:decodeURIComponent(jpg("HD").split(",")[1])})});
 await page.goto("/g/00000000-0000-4000-8000-000000000024");
 await expect(page.locator(".gc-grid-img").first()).toHaveClass(/ready/);
 await page.locator(".gc-grid-img").first().click();
 await expect(page.locator(".gc-photo-original")).toHaveAttribute("src",/Thumb/);
 await expect(page.locator(".gc-photo-original")).toHaveCSS("transform","none");
 expect(previews).toBe(0);expect(original).toBe(0);expect(grades).toBe(0);
 await page.locator(".gc-photo").dblclick();
 await expect(page.locator(".gc-photo-original")).toHaveAttribute("src",/Original/);
 expect(original).toBeGreaterThan(0);
 const before={original,previews};
 const imagem=await page.locator(".gc-photo-original").elementHandle();
 await page.locator(".gc-photo").dblclick();
 await expect(page.locator(".gc-photo-original")).toHaveCSS("transform","none");
 await expect(page.locator(".gc-photo-original")).toHaveAttribute("src",/Original/);
 await expect(page.locator(".gc-photo-original-pending")).toHaveCount(0);
 expect(await imagem!.evaluate(el=>el.isConnected)).toBe(true);
 await page.locator(".gc-photo").dblclick();
 await expect(page.locator(".gc-photo-original")).toHaveCSS("transform",/matrix\(2\.5/);
 expect({original,previews}).toEqual(before);
});

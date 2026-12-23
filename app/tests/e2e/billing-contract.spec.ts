import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { PLANOS_FOTURA } from "../../lib/billing-plans";
import { APPROVED_MONTHLY_PRICES } from "../../lib/pricing-markets";

test.describe("contrato de planos e armazenamento", () => {
  test("mantém os limites comerciais atuais em uma única fonte de verdade", () => {
    expect(PLANOS_FOTURA.gratis.limites.armazenamentoGb).toBe(1);
    expect(PLANOS_FOTURA.essencial.limites.armazenamentoGb).toBe(10);
    expect(PLANOS_FOTURA.profissional.limites.armazenamentoGb).toBe(50);
    expect(PLANOS_FOTURA.studio.limites.armazenamentoGb).toBe(100);
    expect(PLANOS_FOTURA.gratis.limites.uploadMensalGb).toBe(1.1);
    expect(PLANOS_FOTURA.essencial.limites.uploadMensalGb).toBe(11);
    expect(PLANOS_FOTURA.profissional.limites.uploadMensalGb).toBe(55);
    expect(PLANOS_FOTURA.studio.limites.uploadMensalGb).toBe(110);
    expect(PLANOS_FOTURA.gratis.recursos.envioEmail).toBe(false);
    expect(PLANOS_FOTURA.essencial.recursos.envioEmail).toBe(true);


    expect(PLANOS_FOTURA.gratis.recursos.heroEstudio).toBe(false);
    expect(PLANOS_FOTURA.gratis.recursos.heroPremiumTech).toBe(false);
    expect(PLANOS_FOTURA.gratis.recursos.heroFotoGaleria).toBe(false);

    expect(PLANOS_FOTURA.essencial.recursos.heroEstudio).toBe(true);
    expect(PLANOS_FOTURA.essencial.recursos.heroPremiumTech).toBe(false);
    expect(PLANOS_FOTURA.essencial.recursos.heroFotoGaleria).toBe(false);

    for (const codigo of ["profissional", "studio"] as const) {
      expect(PLANOS_FOTURA[codigo].recursos.heroEstudio).toBe(true);
      expect(PLANOS_FOTURA[codigo].recursos.heroPremiumTech).toBe(true);
      expect(PLANOS_FOTURA[codigo].recursos.heroFotoGaleria).toBe(true);
    }

    const landing = fs.readFileSync(
      path.join(process.cwd(), "app", "HomeClient.tsx"),
      "utf8",
    );
    expect(landing).toContain('import { PLANOS_FOTURA');
    expect(landing).toContain('plano.limites.armazenamentoGb');
    expect(landing).toContain("Crie projetos, galerias e cadastre clientes sem limite de quantidade");

    for (const codigo of ["gratis", "essencial", "profissional", "studio"] as const) {
      expect(PLANOS_FOTURA[codigo].limites.galeriasAtivas).toBeNull();
      expect(PLANOS_FOTURA[codigo].limites.clientes).toBeNull();
      expect(PLANOS_FOTURA[codigo].limites.fotosPorGaleria).toBeNull();
    }
  });


  test("hero premium respeita o plano; capa do compartilhamento tem consentimento independente", () => {
    const signed = fs.readFileSync(
      path.join(process.cwd(), "app", "api", "fotos", "signed", "route.ts"),
      "utf8",
    );
    const projetoPublico = fs.readFileSync(
      path.join(process.cwd(), "app", "api", "projeto", "publico", "route.ts"),
      "utf8",
    );
    const workspace = fs.readFileSync(
      path.join(process.cwd(), "app", "dashboard", "projetos", "[id]", "page.tsx"),
      "utf8",
    );
    const perfil = fs.readFileSync(
      path.join(process.cwd(), "app", "perfil", "page.tsx"),
      "utf8",
    );

    expect(signed).toContain("hero_foto_capa_ativo");
    expect(signed).toContain("plano.recursos.heroFotoGaleria");
    expect(projetoPublico).toContain("hero_foto_capa_ativo");
    expect(projetoPublico).toContain("plano.recursos.heroFotoGaleria");
    expect(projetoPublico).toContain("capa_galeria_id");
    expect(projetoPublico).toContain("capa_arquivo");
    expect(workspace).toContain("Usar capa do projeto");
    expect(workspace).toContain("ProjectShareCenter");
    expect(workspace).toContain("Mostrar capa no compartilhamento, mesmo com senha");
    expect(perfil).toContain("Usar a foto de capa do projeto como fundo");
    expect(perfil).toContain("hero_foto_capa_ativo");
    expect(perfil).not.toContain('router.push("/dashboard/heros")');
  });

  test("entitlement de e-mail, franquia visível e retorno ao grátis", () => {
    const send=fs.readFileSync(path.join(process.cwd(),"app","api","galeria","enviar","route.ts"),"utf8");
    const deliver=fs.readFileSync(path.join(process.cwd(),"app","api","galeria","entrega","route.ts"),"utf8");
    const page=fs.readFileSync(path.join(process.cwd(),"app","dashboard","assinatura","BillingPanel.tsx"),"utf8");
    const sql=fs.readFileSync(path.join(process.cwd(),"..","supabase","migrations","20261019221000_align_plan_limits_and_free_fallback.sql"),"utf8");
    expect(send).toContain("planoEfetivoAssinatura(assinatura).recursos.envioEmail");
    expect(deliver).toContain("emailPermitido && !clienteNotificado");
    expect(page).toContain("Envios neste mês (uso justo)");
    expect(page).toContain("MAIS ESCOLHIDO");
    expect(page).not.toContain("RECOMENDADO");
    expect(sql).toContain("v_plan := 'gratis'");
  });

  test("SQL de Storage acompanha os planos e não reintroduz limite oculto de fotos", () => {
    const sql = fs.readFileSync(
      path.join(process.cwd(), "sql", "planos_storage_only_2026.sql"),
      "utf8",
    );

    expect(sql).toContain("when 'gratis' then 1");
    expect(sql).toContain("when 'essencial' then 10");
    expect(sql).toContain("when 'profissional' then 50");
    expect(sql).toContain("when 'studio' then 100");
    expect(sql).toContain("assinaturas_plano_codigo_check");
    expect(sql).toContain("'sem_plano','gratis','legacy','essencial','profissional','studio'");
    expect(sql).not.toContain("v_photo_limit");
    expect(sql).not.toContain("v_current_photos");
  });
  test("preços BRL exibidos e contrato canônico não divergem", () => {
    expect(PLANOS_FOTURA.essencial.precoMensalCentavos).toBe(APPROVED_MONTHLY_PRICES.BRL.essencial);
    expect(PLANOS_FOTURA.profissional.precoMensalCentavos).toBe(APPROVED_MONTHLY_PRICES.BRL.profissional);
    expect(PLANOS_FOTURA.studio.precoMensalCentavos).toBe(APPROVED_MONTHLY_PRICES.BRL.studio);

    const checkout = fs.readFileSync(path.join(process.cwd(),"app","api","billing","checkout","route.ts"),"utf8");
    const webhook = fs.readFileSync(path.join(process.cwd(),"app","api","billing","webhook","route.ts"),"utf8");
    const stripe = fs.readFileSync(path.join(process.cwd(),"lib","stripe-billing.ts"),"utf8");
    expect(checkout).toContain('new Set<PlanoCodigo>(["essencial", "profissional", "studio"])');
    expect(checkout).toContain("stripePricePorPlano");
    expect(stripe).toContain('"Idempotency-Key"');
    const reconciliacao = fs.readFileSync(path.join(process.cwd(),"lib","billing-reconciliation-policy.ts"),"utf8");
    expect(reconciliacao).toContain('s.status === "canceled"');
    expect(reconciliacao).toContain('plano_codigo: "gratis"');
    expect(webhook).toContain("reconciliarAssinaturaStripe");
    expect(webhook).toContain("verificarAssinaturaStripe");
  });

});

import { test, expect } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { dataCalendarioExpirada } from "../../lib/date-only";

const root=process.cwd();
const read=(p:string)=>fs.readFileSync(path.join(root,p),"utf8");

test.describe("product ops polish",()=>{
 test("date-only deadlines end at midnight in Brazil, not UTC",()=>{
  expect(dataCalendarioExpirada("2026-09-25",new Date("2026-09-26T02:59:59Z"))).toBe(false);
  expect(dataCalendarioExpirada("2026-09-25",new Date("2026-09-26T03:00:00Z"))).toBe(true);
 });
 test("manual gallery deletion queues verified cleanup for nested delivery trees and auto-delete stays disabled",()=>{
  const del=read("app/api/galeria/excluir/route.ts");
  const cleanupTest=read("../tests/storage-cleanup.test.ts");
  const vercel=read("vercel.json");
  expect(del).toContain("limpezaPendente: true");
  expect(cleanupTest).toContain("entrega/thumbs/deep/");
  expect(cleanupTest).toContain("without offset skipping");
  expect(vercel).not.toContain("/api/cron/expirar");
 });
 test("PIX usa conferência pelo dono e mantém o Stripe separado nas assinaturas",()=>{
  const source=read("app/api/vendas/checkout/route.ts");
  expect(source).toContain("dono:user.id");
  expect(source).not.toContain("stripe");
  expect(source).toContain("gallerySession");
  expect(source).toContain("listarCatalogoGaleriaHibrido");
  expect(fs.existsSync("app/api/billing/webhook/route.ts")).toBe(true);
 });
 test("admin fair-use helpers remain service-only",()=>{
  const sql=read("sql/product_ops_polish_2026.sql");
  expect(sql).toContain("admin_upload_fair_use_resumo_backend");
  expect(sql).toContain("revoke all on function public.admin_upload_fair_use_resumo_backend() from public, anon, authenticated");
  expect(sql).toContain("grant execute on function public.admin_upload_fair_use_resumo_backend() to service_role");
 });
 test("storage indicator no longer uses the legacy dark card",()=>{
  const source=read("app/dashboard/StorageUsageIndicator.tsx");
  expect(source).toContain("/configuracoes?aba=planos");
  expect(source).not.toContain("rgba(20,20,43,.96)");
  expect(source).not.toContain("rgba(14,14,31,.96)");
 });
});

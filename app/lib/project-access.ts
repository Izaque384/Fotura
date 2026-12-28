import { createHmac, timingSafeEqual } from "crypto";
import type { NextRequest } from "next/server";

const TTL_SEGUNDOS = 60 * 60;

function segredoProjeto() {
  const valor = process.env.GALLERY_SESSION_SECRET?.trim();
  if (!valor) throw new Error("GALLERY_SESSION_SECRET ausente");
  return valor;
}

export function nomeCookieProjeto(projeto: string) {
  return `fotura_project_${projeto.replace(/[^a-zA-Z0-9_-]/g, "")}`;
}

function assinatura(projeto: string, expira: number, versao: string) {
  return createHmac("sha256", segredoProjeto()).update(`project.${projeto}.${expira}.${versao}`).digest("hex");
}

export function criarTokenProjeto(projeto: string, versao: string) {
  const expira = Math.floor(Date.now() / 1000) + TTL_SEGUNDOS;
  return { valor: `${expira}.${assinatura(projeto, expira, versao)}`, maxAge: TTL_SEGUNDOS };
}

export function temAcessoProjeto(req: NextRequest, projeto: string, versao: string) {
  const valor = req.cookies.get(nomeCookieProjeto(projeto))?.value;
  if (!valor) return false;
  const partes = valor.split(".");
  if (partes.length !== 2) return false;
  const [expiraTxt, recebida] = partes;
  const expira = Number(expiraTxt);
  if (!Number.isInteger(expira) || expira < Math.floor(Date.now() / 1000) || !/^[a-f0-9]{64}$/i.test(recebida)) return false;
  const esperada = assinatura(projeto, expira, versao);
  const recebidaBuffer = Buffer.from(recebida, "hex");
  const esperadaBuffer = Buffer.from(esperada, "hex");
  return recebidaBuffer.length === esperadaBuffer.length && timingSafeEqual(recebidaBuffer, esperadaBuffer);
}

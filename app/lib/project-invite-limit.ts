import { createHash } from "node:crypto";
import { hojeNoFuso } from "./date-only";

type Consume = (args: {
  p_scope: string;
  p_key_hash: string;
  p_window_seconds: number;
  p_limit: number;
}) => PromiseLike<{ data: unknown; error: unknown }>;

export async function reserveInvite(projectId: string, email: string, consume: Consume, now = new Date()) {
  async function claim(scope: string, key: string, seconds: number, limit: number) {
    const result = await consume({
      p_scope: scope,
      p_key_hash: createHash("sha256").update(projectId + ":" + key).digest("hex"),
      p_window_seconds: seconds,
      p_limit: limit,
    });
    if (result.error || typeof result.data !== "boolean") throw new Error("Contador indisponível");
    return result.data;
  }
  // Reject rapid retries before reserving a daily slot. Neither key depends on IP.
  if (!await claim("project_invite_recipient", email.trim().toLowerCase(), 60, 1))
    return "Aguarde um minuto entre convites deste projeto para o mesmo e-mail.";
  if (!await claim("project_invite_day", hojeNoFuso(now), 86400, 5))
    return "Este projeto atingiu o limite de 5 tentativas de envio por dia. Tente amanhã, após a meia-noite (horário de Brasília).";
  return null;
}

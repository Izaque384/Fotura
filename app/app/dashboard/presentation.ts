import { rawName } from "../../lib/raw-preview";
/** Strip only known upload prefixes. Never use this value as a storage key. */
export function photoLabel(key: string, index: number) {
  const original=rawName(key);
  if(original)return original;
  const name = key.replace(/^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|\d{13}-\d+-[a-z0-9]+)-/i, "");
  if (!name || /^(?:[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}|[\da-f]{32})(?:\.\w+)?$/i.test(name))
    return `Foto ${String(index + 1).padStart(3,"0")}`;
  return name;
}

export function visibleActivity(event: {acao:string; detalhes?:{titulo?:string}|null}) {
  return !(["galeria_criada","galeria_excluida"].includes(event.acao) &&
    event.detalhes?.titulo === "Temporary cleanup smoke test");
}

export function eventTime(iso:string) {
  return new Date(iso).toLocaleTimeString("pt-BR",{hour:"2-digit",minute:"2-digit",second:"2-digit"});
}

export type ProjectEvent = { tipo: string; data: string };

export function validateEvent(value: unknown): ProjectEvent | null {
  if (!value || typeof value !== "object") return null;
  const { tipo, data } = value as Partial<ProjectEvent>;
  if (typeof tipo !== "string" || tipo.length > 80 || typeof data !== "string")
    return null;
  if (data) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || data.startsWith("0000"))
      return null;
    const day = new Date(data + "T00:00:00Z");
    if (
      !Number.isFinite(day.getTime()) ||
      day.toISOString().slice(0, 10) !== data
    )
      return null;
  }
  return { tipo: tipo.trim(), data };
}

export function readEvent(config: unknown): ProjectEvent {
  return (
    validateEvent((config as { evento?: unknown } | null)?.evento) ?? {
      tipo: "",
      data: "",
    }
  );
}

export function eventLabel(event?: ProjectEvent | null) {
  const date =
    event?.data &&
    new Date(event.data + "T00:00:00Z").toLocaleDateString("pt-BR", {
      dateStyle: "long",
      timeZone: "UTC",
    });
  return [event?.tipo, date].filter(Boolean).join("  /  ");
}

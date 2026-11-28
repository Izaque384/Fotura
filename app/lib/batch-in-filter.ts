// PostgREST .in() puts every value in the request URL. Leave ample room
// for the origin, endpoint, other filters, separators and quoted values.
export const IN_FILTER_MAX_ENCODED = 6000;
export const IN_FILTER_MAX_ITEMS = 40;

export function batchInFilter(values: readonly string[]): string[][] {
  const batches: string[][] = [];
  let batch: string[] = [];
  let size = 0;
  for (const value of new Set(values)) {
    // URLSearchParams matches the SDK's percent encoding, including Unicode.
    // Reserve extra space for escaping quotes and for comma/parenthesis syntax.
    const cost = new URLSearchParams({ v: '"' + value.replace(/["\\]/g, "\\$&") + '"' }).toString().length + 8;
    if (cost > IN_FILTER_MAX_ENCODED) throw new Error("Filtro de mídia excede o tamanho permitido.");
    if (batch.length && (batch.length >= IN_FILTER_MAX_ITEMS || size + cost > IN_FILTER_MAX_ENCODED)) {
      batches.push(batch);
      batch = [];
      size = 0;
    }
    batch.push(value);
    size += cost;
  }
  if (batch.length) batches.push(batch);
  return batches;
}

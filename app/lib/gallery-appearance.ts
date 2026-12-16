export const defaults = {
  x: 50,
  y: 50,
  height: 0,
  shade: 0,
  columns: 4,
  mobile: 2,
  gap: 1,
  align: "inherit",
  font: "editorial",
};
export type Appearance = typeof defaults;
export function appearance(input: unknown): Appearance {
  const v = (input && typeof input === "object" ? input : {}) as Record<
    string,
    unknown
  >;
  const num = (k: keyof Appearance, min: number, max: number) =>
    typeof v[k] === "number" &&
    Number.isInteger(v[k]) &&
    Number(v[k]) >= min &&
    Number(v[k]) <= max
      ? Number(v[k])
      : Number(defaults[k]);
  return {
    x: num("x", 0, 100),
    y: num("y", 0, 100),
    height: num("height", 40, 100),
    shade: num("shade", 0, 65),
    columns: num("columns", 2, 6),
    mobile: num("mobile", 1, 3),
    gap: num("gap", 0, 16),
    align: ["left", "center", "right"].includes(String(v.align))
      ? String(v.align)
      : "inherit",
    font: ["classic", "sora"].includes(String(v.font))
      ? String(v.font)
      : "editorial",
  };
}
export function readAppearance(config: unknown) {
  return appearance((config as { appearance?: unknown } | null)?.appearance);
}

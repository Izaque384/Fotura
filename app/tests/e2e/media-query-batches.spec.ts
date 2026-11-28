import { expect, test } from "@playwright/test";
import { batchInFilter, IN_FILTER_MAX_ENCODED, IN_FILTER_MAX_ITEMS } from "../../lib/batch-in-filter";

test("178, 1000 e 5000 fotos respeitam limite de URL sem perder chaves", () => {
  for (const count of [178, 1000, 5000]) {
    const keys = Array.from({length:count}, (_, i) =>
      "a".repeat(36)+"/"+"b".repeat(36)+"/thumbs/"+"c".repeat(36)+"-"+i+"-IMG_1778.jpg");
    const batches = batchInFilter([...keys, keys[0]]);
    expect(batches.flat()).toEqual(keys);
    expect(batches.length).toBeGreaterThan(1);
    for (const batch of batches) {
      expect(batch.length).toBeLessThanOrEqual(IN_FILTER_MAX_ITEMS);
      const filter = new URLSearchParams({object_key:"in.("+batch.join(",")+")"}).toString();
      expect(filter.length).toBeLessThanOrEqual(IN_FILTER_MAX_ENCODED);
    }
  }
});

test("nomes longos e Unicode são limitados pelo comprimento codificado, não só contagem", () => {
  const keys = Array.from({length:100}, (_,i)=>"a".repeat(80)+"/"+i+"-"+"á😀".repeat(90)+".jpg");
  const batches = batchInFilter(keys);
  expect(batches.flat()).toEqual(keys);
  expect(batches.every(b=>b.length < IN_FILTER_MAX_ITEMS)).toBe(true);
  for(const batch of batches) expect(new URLSearchParams({object_key:"in.("+batch.join(",")+")"}).toString().length).toBeLessThanOrEqual(IN_FILTER_MAX_ENCODED);
  expect(batchInFilter([])).toEqual([]);
});

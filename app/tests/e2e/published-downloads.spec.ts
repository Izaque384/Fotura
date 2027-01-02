import { test, expect } from "@playwright/test";
import { publicationDownloads, publishedWrites } from "../../lib/published-downloads";

test("seleção publicada conserva downloads em salvamento, sincronização e republicação",()=>{
  const defaults={download_ativo:false,download_individual:false,download_completo:false};
  const enabled={download_ativo:true,download_individual:true,download_completo:true};
  const gallery={...defaults,...publicationDownloads(null,"selecao_finalizada")};
  const published="2027-01-02T10:00:00Z";
  function save(body:Parameters<typeof publishedWrites>[0]){
    for(const change of publishedWrites(body)){
      if(!change.other||gallery[change.other]===change.enabled)Object.assign(gallery,change.values);
    }
  }
  expect(gallery).toEqual(enabled);
  save({});
  save({downloadIndividual:false,downloadCompleto:false});
  save({editarIndividual:true,downloadIndividual:true,downloadCompleto:false});
  expect(gallery).toEqual(enabled);
  Object.assign(gallery,publicationDownloads(published,"entrega"));
  expect(gallery).toEqual(enabled);
  save({editarZip:true,downloadCompleto:false});
  expect(gallery).toEqual({...enabled,download_completo:false});
  save({});
  Object.assign(gallery,publicationDownloads(published,"preparando_entrega"));
  expect(gallery).toEqual({...enabled,download_completo:false});
  save({editarIndividual:true,downloadIndividual:false});
  expect(gallery).toEqual(defaults);
});

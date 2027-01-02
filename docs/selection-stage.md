# Finalização da seleção

Referência da definição observada no PostgreSQL de produção. Não é migração.
O gatilho está habilitado (tgenabled = O). INSERT com finalizada verdadeira e
UPDATE de falso ou nulo para verdadeiro passam pela mesma transação. Reabrir
não regride a etapa. Uma seleção já finalizada não repara uma etapa antiga.
A API só aceita finalização em prova sem publicação. A etapa é NOT NULL.

```sql
CREATE OR REPLACE FUNCTION public.sincronizar_etapa_galeria_selecao()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public' AS $function$
begin
  if new.finalizada = true and coalesce(old.finalizada,false) = false then
    update public.galerias
    set etapa = 'selecao_finalizada'
    where id::text = new.galeria
      and prova = true
      and etapa in ('prova','selecao_finalizada');
  end if;
  return new;
end;
$function$;

CREATE TRIGGER trg_sincronizar_etapa_galeria_selecao
AFTER INSERT OR UPDATE OF finalizada ON public.selecoes
FOR EACH ROW EXECUTE FUNCTION public.sincronizar_etapa_galeria_selecao();
```

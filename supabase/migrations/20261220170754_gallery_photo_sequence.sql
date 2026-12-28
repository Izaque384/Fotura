alter table public.galerias
  add column sequencia_principal text[],
  add column sequencia_entrega text[],
  add column revisao_sequencia integer not null default 0;

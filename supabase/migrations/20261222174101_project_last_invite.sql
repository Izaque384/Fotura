alter table public.galeria_projetos
  add column convite_email text,
  add column convite_enviado_em timestamptz;

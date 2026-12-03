-- Administrative notifications: only server role can access event history/read state.
create table public.admin_plan_events (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  old_plan text not null,
  new_plan text not null,
  old_status text not null,
  new_status text not null,
  old_cancel_at_end boolean not null,
  new_cancel_at_end boolean not null,
  created_at timestamptz not null default clock_timestamp()
);
alter table public.admin_plan_events enable row level security;
revoke all on public.admin_plan_events from public, anon, authenticated;
grant select, insert on public.admin_plan_events to service_role;
create index admin_plan_events_recent_idx on public.admin_plan_events(created_at desc);
create index admin_plan_events_user_idx on public.admin_plan_events(user_id);

create table public.admin_notification_seen (
  admin_id uuid primary key references public.admin_usuarios(user_id) on delete cascade,
  seen_at timestamptz not null default '1970-01-01T00:00:00Z'
);
alter table public.admin_notification_seen enable row level security;
revoke all on public.admin_notification_seen from public, anon, authenticated;
grant select, insert, update on public.admin_notification_seen to service_role;

create function public.admin_record_plan_event() returns trigger
language plpgsql security invoker set search_path = ''
as $$
begin
  insert into public.admin_plan_events(user_id, old_plan, new_plan, old_status, new_status, old_cancel_at_end, new_cancel_at_end)
  values (new.user_id, old.plano_codigo, new.plano_codigo, old.status, new.status,
          coalesce(old.cancelar_no_fim,false), coalesce(new.cancelar_no_fim,false));
  return new;
end;
$$;
revoke all on function public.admin_record_plan_event() from public, anon, authenticated;
grant execute on function public.admin_record_plan_event() to service_role;
create trigger admin_plan_change_notification
after update of plano_codigo,status,cancelar_no_fim on public.assinaturas
for each row when (
 old.plano_codigo is distinct from new.plano_codigo
 or old.status is distinct from new.status
 or old.cancelar_no_fim is distinct from new.cancelar_no_fim
) execute function public.admin_record_plan_event();


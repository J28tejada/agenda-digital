-- Cada persona tiene una fila con todos los campos de su planner.
create table public.planner_valores (
  user_id uuid primary key default auth.uid() references auth.users (id) on delete cascade,
  valores jsonb not null default '{}'::jsonb,
  actualizado timestamptz not null default now()
);

-- Las polaroids del Puente.
create table public.puente_entradas (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  id text not null,
  datos jsonb not null,
  creado timestamptz not null default now(),
  primary key (user_id, id)
);

-- Solo cuenta cuántas fotos lee cada persona; no guarda la foto ni su texto.
create table public.lecturas_foto (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  creado timestamptz not null default now()
);
create index lecturas_foto_user_creado on public.lecturas_foto (user_id, creado);

alter table public.planner_valores enable row level security;
alter table public.puente_entradas enable row level security;
alter table public.lecturas_foto enable row level security;

revoke all on public.planner_valores, public.puente_entradas, public.lecturas_foto from anon, authenticated;
grant select, insert, update, delete on public.planner_valores, public.puente_entradas to authenticated;

create policy "Cada quien ve y edita su planner" on public.planner_valores
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create policy "Cada quien ve y edita sus polaroids" on public.puente_entradas
  for all to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

-- Guarda solo los campos que cambiaron, para que el celular y la computadora no se pisen.
create function public.guardar_valores(cambios jsonb) returns void
language sql security invoker set search_path = '' as $$
  insert into public.planner_valores as p (user_id, valores)
  values ((select auth.uid()), cambios)
  on conflict (user_id) do update
    set valores = p.valores || excluded.valores, actualizado = now();
$$;

-- Apunta una lectura de foto y dice si está permitida (máximo 40 cada 24 horas).
create function public.registrar_lectura() returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  quien uuid := (select auth.uid());
begin
  if quien is null then
    return false;
  end if;
  perform pg_advisory_xact_lock(hashtextextended(quien::text, 0));
  if (select count(*) from public.lecturas_foto
      where user_id = quien and creado > now() - interval '24 hours') >= 40 then
    return false;
  end if;
  insert into public.lecturas_foto (user_id) values (quien);
  return true;
end;
$$;

revoke execute on function public.guardar_valores(jsonb), public.registrar_lectura() from public, anon;
grant execute on function public.guardar_valores(jsonb), public.registrar_lectura() to authenticated;

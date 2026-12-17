-- Supremesa POS · nube en Supabase
-- Pega este archivo completo en Supabase → SQL Editor → Run. Se puede volver a correr sin perder datos.
-- Crea solo objetos con prefijo supremesa_, así que convive con otras apps en el mismo proyecto.
-- Un proyecto puede alojar varios restaurantes o sucursales: cada uno es un "local" con sus propios equipos.
--
-- Seguridad: ninguna tabla se puede leer ni escribir directo con la clave pública.
-- Todo pasa por funciones que exigen el token de un equipo vinculado.
-- Lo único público es el menú QR y el envío de solicitudes de mesa, ambos con límites.

create extension if not exists pgcrypto with schema extensions;

create table if not exists public.supremesa_ajustes (
  clave text primary key,
  valor text not null
);

create table if not exists public.supremesa_locales (
  id uuid primary key default gen_random_uuid(),
  nombre text not null,
  publico text not null unique,
  creado timestamptz not null default now(),
  estado jsonb,
  estado_hasta bigint not null default 0,
  menu jsonb,
  menu_hash text
);

create table if not exists public.supremesa_equipos (
  id uuid primary key default gen_random_uuid(),
  local uuid not null references public.supremesa_locales(id) on delete cascade,
  token_hash text not null unique,
  nombre text not null,
  creado timestamptz not null default now(),
  visto timestamptz not null default now(),
  revocado boolean not null default false
);
create index if not exists supremesa_equipos_local on public.supremesa_equipos(local);

create table if not exists public.supremesa_codigos (
  codigo_hash text primary key,
  local uuid not null references public.supremesa_locales(id) on delete cascade,
  expira timestamptz not null
);

create table if not exists public.supremesa_log (
  id bigint generated always as identity primary key,
  local uuid not null references public.supremesa_locales(id) on delete cascade,
  equipo uuid,
  pid text not null,
  cambio jsonb not null,
  creado timestamptz not null default now()
);
create index if not exists supremesa_log_local_id on public.supremesa_log(local, id);
create unique index if not exists supremesa_log_pid on public.supremesa_log(local, pid);

create table if not exists public.supremesa_solicitudes (
  id uuid primary key default gen_random_uuid(),
  local uuid not null references public.supremesa_locales(id) on delete cascade,
  mesa text not null,
  datos jsonb not null,
  creado timestamptz not null default now()
);
create index if not exists supremesa_solicitudes_local on public.supremesa_solicitudes(local, creado);

-- Cerrado por defecto: nadie entra directo a las tablas.
do $$
declare t text;
begin
  foreach t in array array['supremesa_ajustes','supremesa_locales','supremesa_equipos','supremesa_codigos','supremesa_log','supremesa_solicitudes'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on table public.%I from anon, authenticated', t);
  end loop;
end $$;

-- Código de alta: solo quien lo tenga puede crear restaurantes en este proyecto.
insert into public.supremesa_ajustes (clave, valor)
values ('codigo_alta', upper(encode(extensions.gen_random_bytes(5), 'hex')))
on conflict (clave) do nothing;

-- ---------- Funciones internas ----------

create or replace function public.supremesa_hash(p text) returns text
language sql immutable set search_path = public, extensions as $$
  select encode(extensions.digest(coalesce(p, ''), 'sha256'), 'hex')
$$;

create or replace function public.supremesa_token() returns text
language sql volatile set search_path = public, extensions as $$
  select encode(extensions.gen_random_bytes(32), 'hex')
$$;

create or replace function public.supremesa_equipo(p_token text) returns public.supremesa_equipos
language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos;
begin
  select * into e from public.supremesa_equipos where token_hash = public.supremesa_hash(p_token) and not revocado;
  if not found then raise exception 'equipo_no_autorizado' using errcode = 'P0001'; end if;
  if e.visto < now() - interval '2 minutes' then
    update public.supremesa_equipos set visto = now() where id = e.id;
  end if;
  return e;
end $$;

-- ---------- Alta y vinculación de equipos ----------

-- Crea un restaurante (o sucursal) y devuelve el token del primer equipo.
create or replace function public.supremesa_crear(p_alta text, p_nombre text, p_equipo text, p_estado jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare v_alta text; v_local public.supremesa_locales; v_token text;
begin
  select valor into v_alta from public.supremesa_ajustes where clave = 'codigo_alta';
  if v_alta is null or upper(trim(coalesce(p_alta, ''))) <> v_alta then raise exception 'codigo_alta_incorrecto'; end if;
  if coalesce(trim(p_nombre), '') = '' then raise exception 'falta_nombre'; end if;
  if p_estado is null or pg_column_size(p_estado) > 20000000 then raise exception 'estado_invalido'; end if;
  insert into public.supremesa_locales (nombre, publico, estado, estado_hasta)
  values (left(trim(p_nombre), 80), encode(extensions.gen_random_bytes(6), 'hex'), p_estado, 0)
  returning * into v_local;
  v_token := public.supremesa_token();
  insert into public.supremesa_equipos (local, token_hash, nombre)
  values (v_local.id, public.supremesa_hash(v_token), left(coalesce(nullif(trim(p_equipo), ''), 'Equipo'), 60));
  return jsonb_build_object('local', v_local.id, 'publico', v_local.publico, 'nombre', v_local.nombre, 'token', v_token);
end $$;

-- Un equipo ya vinculado genera un código de 8 letras, válido 15 minutos y para un solo equipo.
create or replace function public.supremesa_codigo(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos; v_abc text := 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; v_cod text := ''; v_b bytea; i int;
begin
  e := public.supremesa_equipo(p_token);
  delete from public.supremesa_codigos where expira < now();
  if (select count(*) from public.supremesa_codigos where local = e.local) >= 20 then raise exception 'demasiados_codigos'; end if;
  v_b := extensions.gen_random_bytes(8);
  for i in 0..7 loop v_cod := v_cod || substr(v_abc, 1 + (get_byte(v_b, i) % length(v_abc)), 1); end loop;
  insert into public.supremesa_codigos (codigo_hash, local, expira) values (public.supremesa_hash(v_cod), e.local, now() + interval '15 minutes');
  return jsonb_build_object('codigo', v_cod, 'expira', now() + interval '15 minutes');
end $$;

-- El equipo nuevo canjea el código y recibe su propio token.
create or replace function public.supremesa_canjear(p_codigo text, p_equipo text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare c public.supremesa_codigos; l public.supremesa_locales; v_token text;
begin
  delete from public.supremesa_codigos
  where codigo_hash = public.supremesa_hash(upper(regexp_replace(coalesce(p_codigo, ''), '[^A-Za-z0-9]', '', 'g'))) and expira > now()
  returning * into c;
  if not found then raise exception 'codigo_invalido'; end if;
  select * into l from public.supremesa_locales where id = c.local;
  v_token := public.supremesa_token();
  insert into public.supremesa_equipos (local, token_hash, nombre)
  values (l.id, public.supremesa_hash(v_token), left(coalesce(nullif(trim(p_equipo), ''), 'Equipo'), 60));
  return jsonb_build_object('local', l.id, 'publico', l.publico, 'nombre', l.nombre, 'token', v_token);
end $$;

create or replace function public.supremesa_equipos_lista(p_token text)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos;
begin
  e := public.supremesa_equipo(p_token);
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'nombre', nombre, 'creado', creado, 'visto', visto, 'revocado', revocado, 'yo', id = e.id) order by creado)
    from public.supremesa_equipos where local = e.local), '[]'::jsonb);
end $$;

create or replace function public.supremesa_revocar(p_token text, p_id uuid)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos;
begin
  e := public.supremesa_equipo(p_token);
  update public.supremesa_equipos set revocado = true where id = p_id and local = e.local;
  return found;
end $$;

-- ---------- Sincronización ----------

-- Agrega un cambio al historial del local. pid evita duplicados si se reintenta un envío.
create or replace function public.supremesa_enviar(p_token text, p_pid text, p_cambio jsonb)
returns bigint language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos; v_id bigint;
begin
  e := public.supremesa_equipo(p_token);
  if p_cambio is null or pg_column_size(p_cambio) > 2000000 then raise exception 'cambio_invalido'; end if;
  -- Un escritor a la vez por local: los números del historial quedan en el orden en que se confirman.
  perform pg_advisory_xact_lock(hashtext('supremesa:' || e.local::text));
  select id into v_id from public.supremesa_log where local = e.local and pid = p_pid;
  if found then return v_id; end if;
  insert into public.supremesa_log (local, equipo, pid, cambio) values (e.local, e.id, left(p_pid, 60), p_cambio) returning id into v_id;
  return v_id;
end $$;

-- Devuelve lo nuevo desde p_desde. Si el equipo va muy atrás (o es nuevo) manda también la foto completa.
create or replace function public.supremesa_leer(p_token text, p_desde bigint)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos; l public.supremesa_locales; v_foto boolean; v_desde bigint; v_log jsonb; v_n int; v_sol jsonb;
begin
  e := public.supremesa_equipo(p_token);
  select * into l from public.supremesa_locales where id = e.local;
  v_foto := coalesce(p_desde, 0) <= 0 or p_desde < l.estado_hasta;
  v_desde := case when v_foto then l.estado_hasta else p_desde end;
  select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'pid', x.pid, 'cambio', x.cambio) order by x.id), '[]'::jsonb), count(*)
    into v_log, v_n
    from (select id, pid, cambio from public.supremesa_log where local = e.local and id > v_desde order by id limit 400) x;
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'mesa', s.mesa, 'datos', s.datos, 'creado', s.creado) order by s.creado), '[]'::jsonb)
    into v_sol from (select * from public.supremesa_solicitudes where local = e.local order by creado limit 50) s;
  return jsonb_build_object(
    'nombre', l.nombre, 'publico', l.publico, 'estado_hasta', l.estado_hasta, 'menu_hash', l.menu_hash,
    'estado', case when v_foto then l.estado else null end,
    'foto', v_foto, 'log', v_log, 'mas', v_n >= 400, 'solicitudes', v_sol);
end $$;

-- Guarda una foto completa del estado y borra el historial que ya contiene.
create or replace function public.supremesa_guardar_foto(p_token text, p_hasta bigint, p_estado jsonb)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos;
begin
  e := public.supremesa_equipo(p_token);
  if p_estado is null or pg_column_size(p_estado) > 20000000 then raise exception 'estado_invalido'; end if;
  perform pg_advisory_xact_lock(hashtext('supremesa:' || e.local::text));
  if not exists (select 1 from public.supremesa_log where local = e.local and id = p_hasta) then return false; end if;
  update public.supremesa_locales set estado = p_estado, estado_hasta = p_hasta where id = e.local and estado_hasta < p_hasta;
  if not found then return false; end if;
  delete from public.supremesa_log where local = e.local and id <= p_hasta;
  return true;
end $$;

-- ---------- Menú QR (público) ----------

create or replace function public.supremesa_publicar_menu(p_token text, p_menu jsonb, p_hash text)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos;
begin
  e := public.supremesa_equipo(p_token);
  if p_menu is null or pg_column_size(p_menu) > 1000000 then raise exception 'menu_invalido'; end if;
  update public.supremesa_locales set menu = p_menu, menu_hash = left(p_hash, 80) where id = e.local;
  return true;
end $$;

create or replace function public.supremesa_menu(p_publico text)
returns jsonb language sql stable security definer set search_path = public, extensions as $$
  select menu from public.supremesa_locales where publico = p_publico
$$;

-- El comensal manda un pedido, llama al mesero o pide la cuenta. El equipo del local lo valida al recibirlo.
create or replace function public.supremesa_pedir(p_publico text, p_mesa text, p_datos jsonb)
returns uuid language plpgsql security definer set search_path = public, extensions as $$
declare l public.supremesa_locales; v_id uuid;
begin
  select * into l from public.supremesa_locales where publico = p_publico;
  if not found or l.menu is null then raise exception 'local_no_encontrado'; end if;
  if not coalesce((l.menu->>'enabled')::boolean, true) and p_datos->>'kind' = 'pedido' then raise exception 'pedidos_desactivados'; end if;
  if not exists (select 1 from jsonb_array_elements(l.menu->'tables') t where t->>'id' = p_mesa) then raise exception 'mesa_no_encontrada'; end if;
  if p_datos is null or pg_column_size(p_datos) > 20000 or coalesce(p_datos->>'kind', '') not in ('pedido', 'mesero', 'cuenta') then raise exception 'solicitud_invalida'; end if;
  if (select count(*) from public.supremesa_solicitudes where local = l.id and mesa = p_mesa) >= 5 then raise exception 'mesa_con_pendientes'; end if;
  if (select count(*) from public.supremesa_solicitudes where local = l.id and creado > now() - interval '1 minute') >= 30 then raise exception 'demasiadas_solicitudes'; end if;
  insert into public.supremesa_solicitudes (local, mesa, datos) values (l.id, p_mesa, p_datos) returning id into v_id;
  return v_id;
end $$;

create or replace function public.supremesa_tomar(p_token text, p_ids uuid[])
returns int language plpgsql security definer set search_path = public, extensions as $$
declare e public.supremesa_equipos; v_n int;
begin
  e := public.supremesa_equipo(p_token);
  delete from public.supremesa_solicitudes where local = e.local and id = any(p_ids);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- ---------- Permisos ----------
-- Desde mayo de 2026 Supabase exige permisos explícitos para la API. Solo se expone lo necesario.
revoke all on function public.supremesa_hash(text), public.supremesa_token(), public.supremesa_equipo(text) from public, anon, authenticated;
do $$
declare f text;
begin
  foreach f in array array[
    'supremesa_crear(text,text,text,jsonb)', 'supremesa_codigo(text)', 'supremesa_canjear(text,text)',
    'supremesa_equipos_lista(text)', 'supremesa_revocar(text,uuid)', 'supremesa_enviar(text,text,jsonb)',
    'supremesa_leer(text,bigint)', 'supremesa_guardar_foto(text,bigint,jsonb)', 'supremesa_publicar_menu(text,jsonb,text)',
    'supremesa_menu(text)', 'supremesa_pedir(text,text,jsonb)', 'supremesa_tomar(text,uuid[])'] loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated', f);
  end loop;
end $$;

-- Tu código de alta (guárdalo: lo pide Supremesa al crear un restaurante en esta nube).
select valor as codigo_alta from public.supremesa_ajustes where clave = 'codigo_alta';

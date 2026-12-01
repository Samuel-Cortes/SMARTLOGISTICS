-- =====================================================================
-- Smart Logistics · 03 · Superadmin de la plataforma
-- Cuenta del creador del software para administrar todo el sistema.
--
-- Seguridad:
--   · Ser superadmin NO depende de datos que el usuario pueda editar
--     (user_metadata): depende de la tabla public.superadmin, que no tiene
--     ninguna política ni función expuesta que la escriba. La única forma de
--     agregar una cuenta es public.promover_superadmin(), que solo puede
--     ejecutarse desde SQL con el rol postgres (panel o MCP de Supabase).
--   · Toda función de administración exige además el segundo factor
--     (MFA TOTP): el JWT debe tener aal = 'aal2'. Con solo la contraseña no
--     se obtiene ningún permiso de administración.
--   · Cada acción queda en public.auditoria_admin, que es de solo inserción.
-- =====================================================================

-- ---------- Cuentas de superadmin ----------
create table public.superadmin (
  id uuid primary key references auth.users (id) on delete cascade,
  nombre text not null,
  created_at timestamptz not null default now()
);
comment on table public.superadmin is 'Cuentas con control total de la plataforma. Solo se escribe desde SQL (promover_superadmin).';

alter table public.superadmin enable row level security;
-- Sin políticas: nadie la lee ni la escribe a través de la API.
revoke all on public.superadmin from anon, authenticated;

-- ---------- Bitácora de auditoría ----------
create table public.auditoria_admin (
  id bigint generated always as identity primary key,
  id_admin uuid references auth.users (id) on delete set null,
  accion text not null,
  entidad text,
  id_entidad text,
  detalle jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
comment on table public.auditoria_admin is 'Bitácora inmutable de las acciones del superadmin (quién, qué, sobre qué y cuándo).';
create index auditoria_admin_created_at_idx on public.auditoria_admin (created_at desc);
create index auditoria_admin_id_admin_idx on public.auditoria_admin (id_admin);

alter table public.auditoria_admin enable row level security;
revoke all on public.auditoria_admin from anon, authenticated;

-- La bitácora no se puede modificar ni borrar
create function public.auditoria_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  raise exception 'La bitácora de auditoría no se puede modificar ni borrar.';
end;
$$;

create trigger auditoria_sin_cambios
  before update or delete on public.auditoria_admin
  for each row execute function public.auditoria_inmutable();

create trigger auditoria_sin_vaciar
  before truncate on public.auditoria_admin
  for each statement execute function public.auditoria_inmutable();

-- ---------- Comprobaciones de identidad ----------
-- ¿La cuenta de esta sesión está registrada como superadmin? (sin exigir MFA).
-- Solo informa sobre la propia cuenta; el login lo usa para pedir el código.
create function public.cuenta_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.superadmin s where s.id = (select auth.uid()));
$$;

-- ¿Es superadmin Y pasó el segundo factor en esta sesión?
create function public.es_superadmin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select coalesce((select auth.jwt() ->> 'aal') = 'aal2', false)
     and exists (select 1 from public.superadmin s where s.id = (select auth.uid()));
$$;

-- Lanza un error si quien llama no es un superadmin con MFA
create function public.exigir_superadmin()
returns void
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.es_superadmin() then
    raise exception 'Acceso denegado.' using errcode = '42501';
  end if;
end;
$$;

-- Registro interno en la bitácora (no expuesto a la API)
create function public.auditar(p_accion text, p_entidad text default null, p_id_entidad text default null, p_detalle jsonb default '{}'::jsonb)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.auditoria_admin (id_admin, accion, entidad, id_entidad, detalle)
  values ((select auth.uid()), p_accion, p_entidad, p_id_entidad, coalesce(p_detalle, '{}'::jsonb));
$$;

-- El superadmin (con MFA) puede leer la bitácora
grant select on public.auditoria_admin to authenticated;
create policy "Solo el superadmin lee la auditoría" on public.auditoria_admin
  for select to authenticated using ((select public.es_superadmin()));

-- ---------- Alta de un superadmin (solo desde SQL) ----------
-- Uso, desde el editor SQL de Supabase después de crear la cuenta en
-- Authentication → Users → Add user:
--   select public.promover_superadmin('correo@dominio.com', 'Nombre');
-- El trigger de registro le crea un perfil de trabajador; aquí se elimina
-- para que la cuenta no pueda entrar a los paneles de trabajador ni empresa.
create function public.promover_superadmin(p_email text, p_nombre text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
begin
  select u.id into v_id from auth.users u where lower(u.email) = lower(trim(p_email));
  if v_id is null then
    raise exception 'No existe una cuenta con ese correo. Créala primero en Authentication → Users.';
  end if;
  if exists (select 1 from public.coordinador c where c.id = v_id) then
    raise exception 'Esa cuenta pertenece a una empresa. Usa un correo exclusivo para el superadmin.';
  end if;
  if exists (select 1 from public.postulacion p where p.id_trabajador = v_id) then
    raise exception 'Esa cuenta tiene actividad como trabajador. Usa un correo exclusivo para el superadmin.';
  end if;

  delete from public.perfil pf where pf.id = v_id;
  insert into public.superadmin (id, nombre) values (v_id, coalesce(nullif(trim(p_nombre), ''), 'Superadmin'))
  on conflict (id) do update set nombre = excluded.nombre;
  insert into public.auditoria_admin (id_admin, accion, entidad, id_entidad, detalle)
  values (v_id, 'ALTA_SUPERADMIN', 'superadmin', v_id::text, jsonb_build_object('origen', 'sql'));
  return v_id;
end;
$$;

-- ---------- Casos de uso del superadmin ----------
-- Deja constancia de cada ingreso al panel (después del MFA)
create function public.admin_registrar_ingreso()
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform public.exigir_superadmin();
  perform public.auditar('INGRESO', 'sesion', null, '{}'::jsonb);
end;
$$;

-- Datos del superadmin para el menú
create function public.admin_yo()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_admin public.superadmin;
begin
  perform public.exigir_superadmin();
  select * into v_admin from public.superadmin s where s.id = auth.uid();
  return jsonb_build_object('nombre', v_admin.nombre, 'email', (select u.email from auth.users u where u.id = v_admin.id));
end;
$$;

-- Métricas generales de la plataforma
create function public.admin_resumen()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_hace_7 timestamptz := now() - interval '7 days';
begin
  perform public.exigir_superadmin();
  return jsonb_build_object(
    'empresas', (select count(*) from public.empresa),
    'empresas_verificadas', (select count(*) from public.empresa e where e.verificada),
    'empresas_nuevas_7d', (select count(*) from public.empresa e where e.created_at >= v_hace_7),
    'coordinadores', (select count(*) from public.coordinador),
    'trabajadores', (select count(*) from public.trabajador),
    'trabajadores_nuevos_7d', (select count(*) from public.trabajador t join public.perfil p on p.id = t.id where p.created_at >= v_hace_7),
    'convocatorias_activas', (select count(*) from public.convocatoria c where c.estado = 'ACTIVA' and c.fecha >= public.hoy()),
    'convocatorias', (select count(*) from public.convocatoria),
    'postulaciones', (select count(*) from public.postulacion),
    'seleccionados', (select count(*) from public.postulacion p where p.estado = 'SELECCIONADO')
  );
end;
$$;

-- Empresas registradas más recientemente, con su coordinador y correo
create function public.admin_empresas_recientes(p_limite integer default 8)
returns table (
  id bigint,
  razon_social text,
  sector text,
  ciudad text,
  correo text,
  verificada boolean,
  coordinadores bigint,
  convocatorias bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_superadmin();
  return query
    select e.id, e.razon_social, e.sector, e.ciudad, e.correo, e.verificada,
           (select count(*) from public.coordinador c where c.id_empresa = e.id),
           (select count(*) from public.convocatoria v where v.id_empresa = e.id),
           e.created_at
    from public.empresa e
    order by e.created_at desc
    limit least(greatest(coalesce(p_limite, 8), 1), 50);
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.auditoria_inmutable() from public, anon, authenticated;
revoke execute on function public.exigir_superadmin() from public, anon, authenticated;
revoke execute on function public.auditar(text, text, text, jsonb) from public, anon, authenticated;
revoke execute on function public.promover_superadmin(text, text) from public, anon, authenticated;

revoke execute on function public.cuenta_superadmin() from public, anon;
revoke execute on function public.es_superadmin() from public, anon;
revoke execute on function public.admin_registrar_ingreso() from public, anon;
revoke execute on function public.admin_yo() from public, anon;
revoke execute on function public.admin_resumen() from public, anon;
revoke execute on function public.admin_empresas_recientes(integer) from public, anon;

grant execute on function public.cuenta_superadmin() to authenticated;
grant execute on function public.es_superadmin() to authenticated;
grant execute on function public.admin_registrar_ingreso() to authenticated;
grant execute on function public.admin_yo() to authenticated;
grant execute on function public.admin_resumen() to authenticated;
grant execute on function public.admin_empresas_recientes(integer) to authenticated;

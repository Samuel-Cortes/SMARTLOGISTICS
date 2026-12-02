-- =====================================================================
-- Smart Logistics · 07 · Equipo de la empresa (varios coordinadores)
-- La información es de la EMPRESA, no del coordinador: todos sus
-- coordinadores activos ven y gestionan las mismas convocatorias,
-- candidatos y calificaciones (ya era así por mi_empresa()).
--
-- Roles:
--   TITULAR     · quien registró la empresa (o a quien se le transfirió).
--                 Invita, desactiva y reactiva coordinadores y transfiere
--                 la titularidad. Hay exactamente uno por empresa.
--   COORDINADOR · gestiona convocatorias y candidatos.
--
-- Invitaciones: el titular genera un enlace de un solo uso, ligado al
-- correo invitado y con vencimiento de 7 días. En la base de datos solo
-- se guarda el hash SHA-256 del token, nunca el token.
-- =====================================================================

create type public.rol_coordinador as enum ('TITULAR', 'COORDINADOR');

alter table public.coordinador
  add column rol public.rol_coordinador not null default 'COORDINADOR',
  add column activo boolean not null default true,
  add column created_at timestamptz not null default now();

-- Cada empresa tenía un solo coordinador: el que la registró
update public.coordinador set rol = 'TITULAR';

-- Un solo titular por empresa
create unique index coordinador_un_titular_idx on public.coordinador (id_empresa) where rol = 'TITULAR';

-- ---------- Invitaciones ----------
create table public.invitacion_coordinador (
  id bigint generated always as identity primary key,
  id_empresa bigint not null references public.empresa (id) on delete cascade,
  email text not null check (email = lower(trim(email)) and email like '%_@_%._%'),
  cargo text not null default 'Coordinador de empresa',
  token_hash text not null unique,
  invitada_por uuid references public.perfil (id) on delete set null,
  created_at timestamptz not null default now(),
  expira_en timestamptz not null default now() + interval '7 days',
  aceptada_por uuid references public.perfil (id) on delete set null,
  aceptada_en timestamptz,
  revocada_en timestamptz
);
comment on table public.invitacion_coordinador is 'Invitaciones para sumar coordinadores a una empresa. Solo guarda el hash del token.';
create index invitacion_coordinador_id_empresa_idx on public.invitacion_coordinador (id_empresa);
create index invitacion_coordinador_invitada_por_idx on public.invitacion_coordinador (invitada_por);
create index invitacion_coordinador_aceptada_por_idx on public.invitacion_coordinador (aceptada_por);
-- Una sola invitación vigente por correo y empresa
create unique index invitacion_coordinador_vigente_idx on public.invitacion_coordinador (id_empresa, email)
  where aceptada_en is null and revocada_en is null;

alter table public.invitacion_coordinador enable row level security;
-- Sin políticas: se consulta y se escribe solo con las funciones de abajo.
revoke all on public.invitacion_coordinador from anon, authenticated;

-- ---------- Empresa de quien llama (solo coordinadores activos) ----------
create or replace function public.mi_empresa_registrada()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.id_empresa from public.coordinador c where c.id = (select auth.uid()) and c.activo;
$$;

create or replace function public.mi_empresa()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.id_empresa
  from public.coordinador c
  join public.empresa e on e.id = c.id_empresa
  where c.id = (select auth.uid())
    and c.activo
    and e.estado_validacion = 'APROBADA';
$$;

-- ¿Quien llama es el titular activo de su empresa? (devuelve la empresa)
create function public.mi_empresa_como_titular()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.id_empresa from public.coordinador c
  where c.id = (select auth.uid()) and c.activo and c.rol = 'TITULAR';
$$;

-- Los avisos a la empresa solo llegan a coordinadores activos
create or replace function public.notificar_empresa(p_empresa bigint, p_tipo text, p_mensaje text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.notificacion (id_usuario, tipo, mensaje)
  select c.id, p_tipo, p_mensaje from public.coordinador c where c.id_empresa = p_empresa and c.activo;
$$;

-- Cada coordinador ve su registro y los de su equipo
drop policy "Cada coordinador ve su propio registro" on public.coordinador;
create policy "Cada coordinador ve su registro y su equipo" on public.coordinador
  for select to authenticated using (
    id = (select auth.uid())
    or id_empresa = (select public.mi_empresa_registrada())
  );

-- ---------- Registro (RF-02): se agrega el alta por invitación ----------
create or replace function public.crear_cuenta()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_meta jsonb := coalesce(new.raw_user_meta_data, '{}'::jsonb);
  v_tipo text := upper(coalesce(v_meta ->> 'tipo', 'TRABAJADOR'));
  v_empresa bigint;
  v_invitacion public.invitacion_coordinador;
  v_nombre text;
begin
  if v_tipo = 'EMPRESA' then
    insert into public.perfil (id, nombres, apellidos, modo_activo)
    values (new.id, coalesce(nullif(trim(v_meta ->> 'responsable'), ''), split_part(new.email, '@', 1)), '', 'EMPRESA');
    insert into public.contacto (id, email, celular, pais, departamento)
    values (new.id, new.email, v_meta ->> 'telefono', v_meta ->> 'pais', v_meta ->> 'ciudad');
    insert into public.empresa (razon_social, sector, ciudad, pais, telefono, correo)
    values (
      coalesce(nullif(trim(v_meta ->> 'razon_social'), ''), 'Empresa sin nombre'),
      coalesce(nullif(trim(v_meta ->> 'sector'), ''), 'Otro'),
      v_meta ->> 'ciudad', v_meta ->> 'pais', v_meta ->> 'telefono', new.email
    )
    returning id into v_empresa;
    insert into public.coordinador (id, id_empresa, rol) values (new.id, v_empresa, 'TITULAR');

  elsif v_tipo = 'COORDINADOR' then
    -- Solo con una invitación vigente para este mismo correo
    select * into v_invitacion
    from public.invitacion_coordinador i
    where i.token_hash = encode(extensions.digest(coalesce(v_meta ->> 'invitacion', ''), 'sha256'), 'hex')
      and i.aceptada_en is null and i.revocada_en is null and i.expira_en > now()
    for update;
    if not found or v_invitacion.email <> lower(trim(new.email)) then
      raise exception 'La invitación no es válida, ya se usó o venció.';
    end if;

    v_nombre := coalesce(nullif(trim(v_meta ->> 'nombres'), ''), split_part(new.email, '@', 1));
    insert into public.perfil (id, nombres, apellidos, modo_activo)
    values (new.id, v_nombre, coalesce(trim(v_meta ->> 'apellidos'), ''), 'EMPRESA');
    insert into public.contacto (id, email, celular)
    values (new.id, new.email, nullif(trim(v_meta ->> 'celular'), ''));
    insert into public.coordinador (id, id_empresa, rol, cargo)
    values (new.id, v_invitacion.id_empresa, 'COORDINADOR', v_invitacion.cargo);
    update public.invitacion_coordinador set aceptada_por = new.id, aceptada_en = now() where id = v_invitacion.id;

    perform public.notificar_empresa(v_invitacion.id_empresa, 'EQUIPO',
      format('%s se unió al equipo como %s.', trim(v_nombre || ' ' || coalesce(trim(v_meta ->> 'apellidos'), '')), v_invitacion.cargo));

  else
    insert into public.perfil (id, nombres, apellidos, modo_activo)
    values (
      new.id,
      coalesce(nullif(trim(v_meta ->> 'nombres'), ''), split_part(new.email, '@', 1)),
      coalesce(trim(v_meta ->> 'apellidos'), ''),
      'TRABAJADOR'
    );
    insert into public.contacto (id, email, celular, pais, departamento)
    values (new.id, new.email, v_meta ->> 'celular', v_meta ->> 'pais', v_meta ->> 'departamento');
    insert into public.trabajador (id, ubicacion)
    values (new.id, nullif(concat_ws(', ', nullif(trim(v_meta ->> 'departamento'), ''), nullif(trim(v_meta ->> 'pais'), '')), ''));
  end if;
  return new;
end;
$$;

-- =====================================================================
-- Casos de uso del equipo
-- =====================================================================

-- Miembros del equipo de mi empresa, con su correo de contacto
create function public.equipo_empresa()
returns table (
  id uuid,
  nombres text,
  apellidos text,
  avatar_url text,
  email text,
  cargo text,
  rol public.rol_coordinador,
  activo boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_registrada();
begin
  if v_empresa is null then
    raise exception 'Solo los coordinadores de la empresa pueden ver su equipo.';
  end if;
  return query
    select c.id, pf.nombres, pf.apellidos, pf.avatar_url, ct.email, c.cargo, c.rol, c.activo, c.created_at
    from public.coordinador c
    join public.perfil pf on pf.id = c.id
    left join public.contacto ct on ct.id = c.id
    where c.id_empresa = v_empresa
    order by (c.rol = 'TITULAR') desc, c.activo desc, c.created_at;
end;
$$;

-- Invitaciones vigentes de mi empresa (sin el token)
create function public.invitaciones_empresa()
returns table (
  id bigint,
  email text,
  cargo text,
  invitada_por text,
  created_at timestamptz,
  expira_en timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_registrada();
begin
  if v_empresa is null then
    raise exception 'Solo los coordinadores de la empresa pueden ver sus invitaciones.';
  end if;
  return query
    select i.id, i.email, i.cargo, trim(pf.nombres || ' ' || pf.apellidos), i.created_at, i.expira_en
    from public.invitacion_coordinador i
    left join public.perfil pf on pf.id = i.invitada_por
    where i.id_empresa = v_empresa
      and i.aceptada_en is null and i.revocada_en is null and i.expira_en > now()
    order by i.created_at desc;
end;
$$;

-- El titular invita a un coordinador. Devuelve el token UNA sola vez.
create function public.invitar_coordinador(p_email text, p_cargo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_como_titular();
  v_email text := lower(trim(coalesce(p_email, '')));
  v_cargo text := coalesce(nullif(trim(p_cargo), ''), 'Coordinador de empresa');
  v_token text;
  v_id bigint;
  v_expira timestamptz;
begin
  if v_empresa is null then
    raise exception 'Solo el titular de la empresa puede invitar coordinadores.';
  end if;
  if not public.empresa_aprobada(v_empresa) then
    raise exception 'Tu empresa debe estar aprobada para sumar coordinadores.';
  end if;
  if v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'Ingresa un correo válido.';
  end if;
  if length(v_cargo) > 80 then
    raise exception 'El cargo no puede superar 80 caracteres.';
  end if;
  if exists (
    select 1 from public.coordinador c join public.contacto ct on ct.id = c.id
    where c.id_empresa = v_empresa and lower(ct.email) = v_email
  ) then
    raise exception 'Esa persona ya hace parte del equipo.';
  end if;
  if (select count(*) from public.invitacion_coordinador i
      where i.id_empresa = v_empresa and i.aceptada_en is null and i.revocada_en is null and i.expira_en > now()) >= 10 then
    raise exception 'Tienes 10 invitaciones pendientes. Revoca alguna antes de crear otra.';
  end if;

  -- Si ya había una invitación pendiente para ese correo, se reemplaza
  update public.invitacion_coordinador set revocada_en = now()
  where id_empresa = v_empresa and email = v_email and aceptada_en is null and revocada_en is null;

  v_token := encode(extensions.gen_random_bytes(24), 'hex');
  insert into public.invitacion_coordinador (id_empresa, email, cargo, token_hash, invitada_por)
  values (v_empresa, v_email, v_cargo, encode(extensions.digest(v_token, 'sha256'), 'hex'), auth.uid())
  returning id, expira_en into v_id, v_expira;

  return jsonb_build_object('id', v_id, 'token', v_token, 'email', v_email, 'expira_en', v_expira);
end;
$$;

-- El titular revoca una invitación pendiente
create function public.revocar_invitacion(p_invitacion bigint)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.mi_empresa_como_titular() is null then
    raise exception 'Solo el titular de la empresa puede revocar invitaciones.';
  end if;
  update public.invitacion_coordinador set revocada_en = now()
  where id = p_invitacion and id_empresa = public.mi_empresa_como_titular()
    and aceptada_en is null and revocada_en is null;
  if not found then
    raise exception 'La invitación no existe o ya no está pendiente.';
  end if;
end;
$$;

-- Datos públicos de una invitación (para la página de registro). Quien tiene
-- el enlace puede ver a qué empresa lo invitan y con qué correo.
create function public.consultar_invitacion(p_token text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_invitacion public.invitacion_coordinador;
begin
  if p_token is null or p_token !~ '^[0-9a-f]{48}$' then
    return null;
  end if;
  select * into v_invitacion from public.invitacion_coordinador i
  where i.token_hash = encode(extensions.digest(p_token, 'sha256'), 'hex')
    and i.aceptada_en is null and i.revocada_en is null and i.expira_en > now();
  if not found then
    return null;
  end if;
  return jsonb_build_object(
    'empresa', (select e.razon_social from public.empresa e where e.id = v_invitacion.id_empresa),
    'email', v_invitacion.email,
    'cargo', v_invitacion.cargo,
    'expira_en', v_invitacion.expira_en
  );
end;
$$;

-- El titular desactiva o reactiva a un coordinador (no a sí mismo)
create function public.cambiar_estado_coordinador(p_coordinador uuid, p_activo boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_como_titular();
  v_objetivo public.coordinador;
  v_nombre text;
begin
  if v_empresa is null then
    raise exception 'Solo el titular de la empresa puede gestionar el equipo.';
  end if;
  if p_coordinador = auth.uid() then
    raise exception 'No puedes desactivarte a ti mismo. Transfiere antes la titularidad.';
  end if;
  select * into v_objetivo from public.coordinador c where c.id = p_coordinador and c.id_empresa = v_empresa for update;
  if not found then
    raise exception 'Esa persona no hace parte de tu equipo.';
  end if;
  update public.coordinador set activo = coalesce(p_activo, false) where id = p_coordinador;
  select trim(pf.nombres || ' ' || pf.apellidos) into v_nombre from public.perfil pf where pf.id = p_coordinador;
  if p_activo then
    perform public.notificar(p_coordinador, 'EQUIPO', 'Tu acceso al panel de la empresa fue reactivado.');
  end if;
  perform public.notificar_empresa(v_empresa, 'EQUIPO',
    format('%s fue %s del equipo.', v_nombre, case when p_activo then 'reactivado' else 'desactivado' end));
end;
$$;

-- El titular cede la titularidad a otro coordinador activo
create function public.transferir_titularidad(p_coordinador uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_como_titular();
  v_nombre text;
begin
  if v_empresa is null then
    raise exception 'Solo el titular de la empresa puede transferir la titularidad.';
  end if;
  if p_coordinador = auth.uid() then
    raise exception 'Ya eres el titular.';
  end if;
  if not exists (
    select 1 from public.coordinador c where c.id = p_coordinador and c.id_empresa = v_empresa and c.activo
  ) then
    raise exception 'Solo puedes transferir la titularidad a un coordinador activo de tu equipo.';
  end if;
  update public.coordinador set rol = 'COORDINADOR' where id = auth.uid();
  update public.coordinador set rol = 'TITULAR' where id = p_coordinador;
  select trim(pf.nombres || ' ' || pf.apellidos) into v_nombre from public.perfil pf where pf.id = p_coordinador;
  perform public.notificar_empresa(v_empresa, 'EQUIPO', format('%s es ahora titular de la empresa.', v_nombre));
end;
$$;

-- Superadmin: el responsable que se muestra es el titular
create or replace function public.admin_empresas(p_estado public.estado_validacion default null)
returns table (
  id bigint,
  razon_social text,
  nit text,
  sector text,
  ciudad text,
  pais text,
  telefono text,
  correo text,
  verificada boolean,
  estado_validacion public.estado_validacion,
  motivo_validacion text,
  validada_en timestamptz,
  responsable text,
  correo_responsable text,
  celular_responsable text,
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
    select e.id, e.razon_social, e.nit, e.sector, e.ciudad, e.pais, e.telefono, e.correo, e.verificada,
           e.estado_validacion, e.motivo_validacion, e.validada_en,
           r.responsable, r.email, r.celular,
           (select count(*) from public.coordinador c where c.id_empresa = e.id and c.activo),
           (select count(*) from public.convocatoria v where v.id_empresa = e.id),
           e.created_at
    from public.empresa e
    left join lateral (
      select trim(pf.nombres || ' ' || pf.apellidos) as responsable, ct.email, ct.celular
      from public.coordinador c
      join public.perfil pf on pf.id = c.id
      left join public.contacto ct on ct.id = c.id
      where c.id_empresa = e.id
      order by (c.rol = 'TITULAR') desc, pf.created_at
      limit 1
    ) r on true
    where p_estado is null or e.estado_validacion = p_estado
    order by (e.estado_validacion = 'PENDIENTE') desc, e.created_at desc;
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.mi_empresa_como_titular() from public, anon;
revoke execute on function public.equipo_empresa() from public, anon;
revoke execute on function public.invitaciones_empresa() from public, anon;
revoke execute on function public.invitar_coordinador(text, text) from public, anon;
revoke execute on function public.revocar_invitacion(bigint) from public, anon;
revoke execute on function public.cambiar_estado_coordinador(uuid, boolean) from public, anon;
revoke execute on function public.transferir_titularidad(uuid) from public, anon;
revoke execute on function public.consultar_invitacion(text) from public;
revoke execute on function public.notificar_empresa(bigint, text, text) from public, anon, authenticated;

grant execute on function public.mi_empresa_como_titular() to authenticated;
grant execute on function public.equipo_empresa() to authenticated;
grant execute on function public.invitaciones_empresa() to authenticated;
grant execute on function public.invitar_coordinador(text, text) to authenticated;
grant execute on function public.revocar_invitacion(bigint) to authenticated;
grant execute on function public.cambiar_estado_coordinador(uuid, boolean) to authenticated;
grant execute on function public.transferir_titularidad(uuid) to authenticated;
-- La página de registro por invitación se abre sin sesión
grant execute on function public.consultar_invitacion(text) to anon, authenticated;

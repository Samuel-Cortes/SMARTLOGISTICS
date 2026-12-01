-- =====================================================================
-- Smart Logistics · 04 · Validación de empresas por el superadmin
-- Una empresa nueva queda PENDIENTE: puede iniciar sesión, pero no opera
-- (no publica, no selecciona, no asigna, no califica) ni es visible para los
-- trabajadores hasta que el superadmin la APRUEBE. El superadmin también puede
-- RECHAZAR (con motivo), SUSPENDER (con motivo) y REACTIVAR.
-- Los trabajadores no pasan por validación.
-- =====================================================================

create type public.estado_validacion as enum ('PENDIENTE', 'APROBADA', 'RECHAZADA', 'SUSPENDIDA');

alter table public.empresa
  add column estado_validacion public.estado_validacion not null default 'PENDIENTE',
  add column motivo_validacion text,
  add column validada_en timestamptz;
comment on column public.empresa.estado_validacion is 'Alta de la empresa en la plataforma (la decide el superadmin). Distinta de "verificada", que depende de los documentos legales.';

-- Las empresas que ya existían (demostración y pruebas) quedan habilitadas
update public.empresa set estado_validacion = 'APROBADA', validada_en = now();

create index empresa_estado_validacion_idx on public.empresa (estado_validacion);

-- ---------- Empresa de quien llama ----------
-- Empresa del coordinador aunque no esté aprobada (pantalla "en revisión")
create function public.mi_empresa_registrada()
returns bigint
language sql
stable
security definer
set search_path = ''
as $$
  select c.id_empresa from public.coordinador c where c.id = (select auth.uid());
$$;

-- Empresa del coordinador SOLO si está aprobada. Todas las reglas de negocio
-- de la empresa (publicar, seleccionar, asignar, calificar, ver candidatos)
-- usan esta función, así que una empresa no aprobada queda sin permisos.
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
    and e.estado_validacion = 'APROBADA';
$$;

create function public.empresa_aprobada(p_empresa bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.empresa e where e.id = p_empresa and e.estado_validacion = 'APROBADA');
$$;

-- ¿El trabajador que llama tiene una postulación con esa empresa / convocatoria?
-- (para que conserve su historial si la empresa se suspende)
create function public.participo_en_empresa(p_empresa bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.postulacion p
    join public.convocatoria c on c.id = p.id_convocatoria
    where c.id_empresa = p_empresa and p.id_trabajador = (select auth.uid())
  );
$$;

create function public.participo_en_convocatoria(p_convocatoria bigint)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.postulacion p
    where p.id_convocatoria = p_convocatoria and p.id_trabajador = (select auth.uid())
  );
$$;

-- ---------- Visibilidad ----------
drop policy "Empresas visibles para usuarios autenticados" on public.empresa;
create policy "Empresas aprobadas, la propia o con las que se trabajó" on public.empresa
  for select to authenticated using (
    estado_validacion = 'APROBADA'
    or id = (select public.mi_empresa_registrada())
    or (select public.es_superadmin())
    or public.participo_en_empresa(id)
  );

drop policy "Convocatorias visibles para usuarios autenticados" on public.convocatoria;
create policy "Convocatorias de empresas aprobadas, propias o con postulación" on public.convocatoria
  for select to authenticated using (
    public.empresa_aprobada(id_empresa)
    or id_empresa = (select public.mi_empresa_registrada())
    or (select public.es_superadmin())
    or public.participo_en_convocatoria(id)
  );

-- ---------- RF-17 · Postularse: además, la empresa debe estar aprobada ----------
create or replace function public.postularse(p_convocatoria bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.convocatoria;
  v_id bigint;
begin
  if not exists (select 1 from public.trabajador t where t.id = auth.uid()) then
    raise exception 'Solo una cuenta de trabajador puede postularse.';
  end if;
  select * into v_conv from public.convocatoria c where c.id = p_convocatoria for update;
  if not found or not public.empresa_aprobada(v_conv.id_empresa) then
    raise exception 'La convocatoria no existe.';
  end if;
  if v_conv.estado <> 'ACTIVA' or v_conv.fecha < public.hoy() then
    raise exception 'Esta convocatoria ya no recibe postulaciones.';
  end if;
  if v_conv.plazas_disponibles = 0 then
    raise exception 'La convocatoria ya no tiene plazas disponibles.';
  end if;
  if exists (
    select 1 from public.postulacion p
    where p.id_convocatoria = p_convocatoria and p.id_trabajador = auth.uid()
  ) then
    raise exception 'Ya tienes una postulación en esta convocatoria.';
  end if;

  insert into public.postulacion (id_convocatoria, id_trabajador)
  values (p_convocatoria, auth.uid())
  returning id into v_id;

  perform public.notificar_empresa(v_conv.id_empresa, 'NUEVA_POSTULACION',
    format('Nuevo candidato para «%s».', v_conv.titulo));
  return v_id;
end;
$$;

-- RF-21/22 · Un trabajador no puede aceptar una asignación de una empresa no aprobada
create or replace function public.responder_asignacion(p_postulacion bigint, p_acepta boolean, p_motivo text default null)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.postulacion;
  v_conv public.convocatoria;
  v_nombre text;
begin
  select * into v_post from public.postulacion p
  where p.id = p_postulacion and p.id_trabajador = auth.uid()
  for update;
  if not found or v_post.origen <> 'ASIGNACION_DIRECTA' or v_post.respuesta_trabajador is distinct from 'PENDIENTE' then
    raise exception 'No tienes una asignación pendiente con ese identificador.';
  end if;
  select * into v_conv from public.convocatoria c where c.id = v_post.id_convocatoria for update;
  select trim(pf.nombres || ' ' || pf.apellidos) into v_nombre from public.perfil pf where pf.id = auth.uid();

  if p_acepta then
    if not public.empresa_aprobada(v_conv.id_empresa) then
      raise exception 'Esta empresa no está habilitada en este momento. No puedes aceptar la asignación.';
    end if;
    if v_conv.fecha < public.hoy() then
      raise exception 'La fecha de esta asignación ya pasó.';
    end if;
    if v_conv.plazas_disponibles = 0 then
      raise exception 'La convocatoria ya no tiene plazas disponibles.';
    end if;
    update public.postulacion
       set estado = 'SELECCIONADO', respuesta_trabajador = 'ACEPTADA', updated_at = now()
     where id = p_postulacion;
    update public.convocatoria
       set plazas_disponibles = plazas_disponibles - 1,
           estado = case when plazas_disponibles - 1 = 0 then 'CERRADA'::public.estado_convocatoria else estado end
     where id = v_conv.id;
    perform public.notificar_empresa(v_conv.id_empresa, 'ASIGNACION_ACEPTADA',
      format('%s aceptó la asignación a «%s».', v_nombre, v_conv.titulo));
  else
    if coalesce(trim(p_motivo), '') = '' then
      raise exception 'Indica el motivo del rechazo.';
    end if;
    update public.postulacion
       set estado = 'NO_SELECCIONADO', respuesta_trabajador = 'RECHAZADA',
           motivo_rechazo = trim(p_motivo), updated_at = now()
     where id = p_postulacion;
    perform public.notificar_empresa(v_conv.id_empresa, 'ASIGNACION_RECHAZADA',
      format('%s rechazó la asignación a «%s». Motivo: %s', v_nombre, v_conv.titulo, trim(p_motivo)));
  end if;
end;
$$;

-- RF-13 · Mensaje claro si una empresa no aprobada intenta publicar
create or replace function public.guardar_convocatoria(
  p_id bigint,
  p_titulo text,
  p_categoria public.categoria_convocatoria,
  p_ubicacion text,
  p_fecha date,
  p_hora_inicio time,
  p_hora_fin time,
  p_plazas integer,
  p_remuneracion integer,
  p_descripcion text,
  p_requisitos text[] default '{}'
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa();
  v_conv public.convocatoria;
  v_seleccionados integer;
  v_id bigint;
  v_requisito text;
  v_orden integer := 0;
  v_razon_social text;
begin
  if v_empresa is null then
    if public.mi_empresa_registrada() is not null then
      raise exception 'Tu empresa aún no está habilitada en Smart Logistics: no puede publicar convocatorias.';
    end if;
    raise exception 'Solo un coordinador de empresa puede publicar convocatorias.';
  end if;
  if coalesce(trim(p_titulo), '') = '' or coalesce(trim(p_ubicacion), '') = '' or coalesce(trim(p_descripcion), '') = '' then
    raise exception 'El cargo, la ubicación y la descripción son obligatorios.';
  end if;
  if p_plazas is null or p_plazas < 1 then
    raise exception 'El número de trabajadores debe ser mayor que cero.';
  end if;
  if p_remuneracion is null or p_remuneracion <= 0 then
    raise exception 'La remuneración debe ser mayor que cero.';
  end if;
  if p_hora_fin <= p_hora_inicio then
    raise exception 'La hora de fin debe ser posterior a la hora de inicio.';
  end if;

  if p_id is null then
    if p_fecha < public.hoy() then
      raise exception 'La fecha no puede ser anterior a hoy.';
    end if;
    insert into public.convocatoria
      (id_empresa, creada_por, titulo, categoria, ubicacion, fecha, hora_inicio, hora_fin,
       plazas_totales, plazas_disponibles, remuneracion, descripcion)
    values
      (v_empresa, auth.uid(), trim(p_titulo), p_categoria, trim(p_ubicacion), p_fecha, p_hora_inicio, p_hora_fin,
       p_plazas, p_plazas, p_remuneracion, trim(p_descripcion))
    returning id into v_id;

    -- RF-25 · Aviso de nueva convocatoria a los trabajadores
    select e.razon_social into v_razon_social from public.empresa e where e.id = v_empresa;
    insert into public.notificacion (id_usuario, tipo, mensaje)
    select t.id, 'NUEVA_CONVOCATORIA', format('%s publicó «%s».', v_razon_social, trim(p_titulo))
    from public.trabajador t;
  else
    select * into v_conv from public.convocatoria c where c.id = p_id for update;
    if not found or v_conv.id_empresa <> v_empresa then
      raise exception 'La convocatoria no pertenece a tu empresa.';
    end if;
    if p_fecha <> v_conv.fecha and p_fecha < public.hoy() then
      raise exception 'La nueva fecha no puede ser anterior a hoy.';
    end if;
    select count(*) into v_seleccionados
    from public.postulacion p
    where p.id_convocatoria = p_id and p.estado = 'SELECCIONADO';
    if p_plazas < v_seleccionados then
      raise exception 'Ya hay % trabajadores seleccionados: las plazas no pueden ser menos.', v_seleccionados;
    end if;
    update public.convocatoria set
      titulo = trim(p_titulo),
      categoria = p_categoria,
      ubicacion = trim(p_ubicacion),
      fecha = p_fecha,
      hora_inicio = p_hora_inicio,
      hora_fin = p_hora_fin,
      plazas_totales = p_plazas,
      plazas_disponibles = p_plazas - v_seleccionados,
      remuneracion = p_remuneracion,
      descripcion = trim(p_descripcion),
      estado = case
        when estado = 'CANCELADA' then estado
        when p_plazas - v_seleccionados = 0 then 'CERRADA'::public.estado_convocatoria
        else 'ACTIVA'::public.estado_convocatoria
      end
    where id = p_id;
    delete from public.requisito r where r.id_convocatoria = p_id;
    v_id := p_id;
  end if;

  foreach v_requisito in array coalesce(p_requisitos, '{}'::text[]) loop
    v_requisito := trim(v_requisito);
    continue when v_requisito = '';
    v_orden := v_orden + 1;
    insert into public.requisito (id_convocatoria, descripcion, orden) values (v_id, v_requisito, v_orden);
  end loop;
  return v_id;
end;
$$;

-- =====================================================================
-- Superadmin · Gestión de empresas
-- =====================================================================

-- Listado de empresas (todas o por estado), con el responsable y su contacto
create function public.admin_empresas(p_estado public.estado_validacion default null)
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
           (select count(*) from public.coordinador c where c.id_empresa = e.id),
           (select count(*) from public.convocatoria v where v.id_empresa = e.id),
           e.created_at
    from public.empresa e
    left join lateral (
      select trim(pf.nombres || ' ' || pf.apellidos) as responsable, ct.email, ct.celular
      from public.coordinador c
      join public.perfil pf on pf.id = c.id
      left join public.contacto ct on ct.id = c.id
      where c.id_empresa = e.id
      order by pf.created_at
      limit 1
    ) r on true
    where p_estado is null or e.estado_validacion = p_estado
    order by (e.estado_validacion = 'PENDIENTE') desc, e.created_at desc;
end;
$$;

-- Cambia el estado de validación de una empresa.
-- Transiciones permitidas:
--   PENDIENTE  → APROBADA | RECHAZADA
--   RECHAZADA  → APROBADA            (reconsideración)
--   APROBADA   → SUSPENDIDA
--   SUSPENDIDA → APROBADA            (reactivación)
-- Rechazar y suspender exigen motivo; queda en la auditoría y se notifica a
-- los coordinadores de la empresa.
create function public.admin_cambiar_estado_empresa(
  p_empresa bigint,
  p_estado public.estado_validacion,
  p_motivo text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa public.empresa;
  v_motivo text := nullif(trim(p_motivo), '');
  v_accion text;
  v_mensaje text;
begin
  perform public.exigir_superadmin();
  select * into v_empresa from public.empresa e where e.id = p_empresa for update;
  if not found then
    raise exception 'La empresa no existe.';
  end if;

  if not (
    (v_empresa.estado_validacion = 'PENDIENTE' and p_estado in ('APROBADA', 'RECHAZADA'))
    or (v_empresa.estado_validacion = 'RECHAZADA' and p_estado = 'APROBADA')
    or (v_empresa.estado_validacion = 'APROBADA' and p_estado = 'SUSPENDIDA')
    or (v_empresa.estado_validacion = 'SUSPENDIDA' and p_estado = 'APROBADA')
  ) then
    raise exception 'No se puede pasar una empresa de % a %.', v_empresa.estado_validacion, p_estado;
  end if;
  if p_estado in ('RECHAZADA', 'SUSPENDIDA') and v_motivo is null then
    raise exception 'Indica el motivo: la empresa lo verá en su cuenta.';
  end if;
  if v_motivo is not null and length(v_motivo) > 500 then
    raise exception 'El motivo no puede superar 500 caracteres.';
  end if;

  update public.empresa set
    estado_validacion = p_estado,
    motivo_validacion = case when p_estado = 'APROBADA' then null else v_motivo end,
    validada_en = now()
  where id = p_empresa;

  v_accion := case
    when p_estado = 'APROBADA' and v_empresa.estado_validacion = 'SUSPENDIDA' then 'EMPRESA_REACTIVADA'
    when p_estado = 'APROBADA' then 'EMPRESA_APROBADA'
    when p_estado = 'RECHAZADA' then 'EMPRESA_RECHAZADA'
    else 'EMPRESA_SUSPENDIDA'
  end;
  v_mensaje := case v_accion
    when 'EMPRESA_APROBADA' then format('¡%s fue aprobada! Ya puedes publicar convocatorias en Smart Logistics.', v_empresa.razon_social)
    when 'EMPRESA_REACTIVADA' then format('%s fue reactivada. Ya puedes operar de nuevo en Smart Logistics.', v_empresa.razon_social)
    when 'EMPRESA_RECHAZADA' then format('El registro de %s no fue aprobado. Motivo: %s', v_empresa.razon_social, v_motivo)
    else format('%s fue suspendida. Motivo: %s', v_empresa.razon_social, v_motivo)
  end;

  perform public.notificar_empresa(p_empresa, 'VALIDACION_EMPRESA', v_mensaje);
  perform public.auditar(v_accion, 'empresa', p_empresa::text, jsonb_build_object(
    'razon_social', v_empresa.razon_social,
    'estado_anterior', v_empresa.estado_validacion,
    'estado_nuevo', p_estado,
    'motivo', v_motivo
  ));
end;
$$;

-- Métricas: se agregan las empresas pendientes de validación
create or replace function public.admin_resumen()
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
    'empresas_pendientes', (select count(*) from public.empresa e where e.estado_validacion = 'PENDIENTE'),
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

-- Empresas recientes: se agrega el estado de validación
drop function public.admin_empresas_recientes(integer);
create function public.admin_empresas_recientes(p_limite integer default 8)
returns table (
  id bigint,
  razon_social text,
  sector text,
  ciudad text,
  correo text,
  verificada boolean,
  estado_validacion public.estado_validacion,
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
    select e.id, e.razon_social, e.sector, e.ciudad, e.correo, e.verificada, e.estado_validacion,
           (select count(*) from public.coordinador c where c.id_empresa = e.id),
           (select count(*) from public.convocatoria v where v.id_empresa = e.id),
           e.created_at
    from public.empresa e
    order by e.created_at desc
    limit least(greatest(coalesce(p_limite, 8), 1), 50);
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.mi_empresa_registrada() from public, anon;
revoke execute on function public.empresa_aprobada(bigint) from public, anon;
revoke execute on function public.participo_en_empresa(bigint) from public, anon;
revoke execute on function public.participo_en_convocatoria(bigint) from public, anon;
revoke execute on function public.admin_empresas(public.estado_validacion) from public, anon;
revoke execute on function public.admin_cambiar_estado_empresa(bigint, public.estado_validacion, text) from public, anon;
revoke execute on function public.admin_empresas_recientes(integer) from public, anon;

grant execute on function public.mi_empresa_registrada() to authenticated;
grant execute on function public.empresa_aprobada(bigint) to authenticated;
grant execute on function public.participo_en_empresa(bigint) to authenticated;
grant execute on function public.participo_en_convocatoria(bigint) to authenticated;
grant execute on function public.admin_empresas(public.estado_validacion) to authenticated;
grant execute on function public.admin_cambiar_estado_empresa(bigint, public.estado_validacion, text) to authenticated;
grant execute on function public.admin_empresas_recientes(integer) to authenticated;

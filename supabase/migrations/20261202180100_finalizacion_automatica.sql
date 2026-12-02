-- =====================================================================
-- Smart Logistics · 09 · Finalización automática y reglas por hora
-- Antes las reglas solo miraban la FECHA: una convocatoria de hoy seguía
-- "activa" y recibía postulaciones aunque su servicio ya hubiera terminado,
-- y ninguna convocatoria pasaba nunca a finalizada.
--
-- Ahora, con la hora de Colombia:
--   · servicio iniciado  = fecha + hora_inicio ya pasó
--   · servicio terminado = fecha + hora_fin ya pasó
--   · una tarea de pg_cron finaliza cada 5 minutos las convocatorias
--     terminadas: pasan a FINALIZADA y sus postulaciones sin decisión
--     quedan como NO_SELECCIONADO (con aviso al trabajador).
--   · No se puede postular, asignar, aceptar una asignación ni editar
--     cuando el servicio ya empezó; seleccionar se puede hasta que termine;
--     calificar solo cuando terminó.
-- =====================================================================

-- ---------- Momento actual y estado del servicio ----------
create function public.ahora_colombia()
returns timestamp
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'America/Bogota')::timestamp;
$$;

create function public.convocatoria_iniciada(p_fecha date, p_hora_inicio time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_fecha + p_hora_inicio) <= public.ahora_colombia();
$$;

create function public.convocatoria_terminada(p_fecha date, p_hora_fin time)
returns boolean
language sql
stable
set search_path = ''
as $$
  select (p_fecha + p_hora_fin) <= public.ahora_colombia();
$$;

-- ---------- Una convocatoria revocada o finalizada ya no se modifica ----------
create or replace function public.convocatoria_revocada_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.estado in ('CANCELADA', 'FINALIZADA')
     and (to_jsonb(new) - 'candidatos') is distinct from (to_jsonb(old) - 'candidatos') then
    raise exception 'Esta convocatoria %, ya no se puede modificar.',
      case when old.estado = 'CANCELADA' then 'fue revocada' else 'ya finalizó' end;
  end if;
  return new;
end;
$$;

-- ---------- Tarea automática: finalizar convocatorias terminadas ----------
create function public.finalizar_convocatorias_vencidas()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids bigint[];
begin
  with finalizadas as (
    update public.convocatoria c set estado = 'FINALIZADA'
    where c.estado in ('ACTIVA', 'CERRADA')
      and public.convocatoria_terminada(c.fecha, c.hora_fin)
    returning c.id
  )
  select coalesce(array_agg(id), '{}') into v_ids from finalizadas;

  if cardinality(v_ids) = 0 then
    return 0;
  end if;

  -- Quien seguía en revisión (o con una asignación sin responder) se entera
  insert into public.notificacion (id_usuario, tipo, mensaje)
  select p.id_trabajador, 'CONVOCATORIA_FINALIZADA',
         format('La convocatoria «%s» finalizó y tu postulación no fue seleccionada.', c.titulo)
  from public.postulacion p
  join public.convocatoria c on c.id = p.id_convocatoria
  where p.id_convocatoria = any (v_ids) and p.estado = 'EN_REVISION';

  update public.postulacion p set
    estado = 'NO_SELECCIONADO',
    respuesta_trabajador = case when p.respuesta_trabajador = 'PENDIENTE' then null else p.respuesta_trabajador end,
    motivo_rechazo = coalesce(p.motivo_rechazo, 'La convocatoria finalizó sin selección'),
    updated_at = now()
  where p.id_convocatoria = any (v_ids) and p.estado = 'EN_REVISION';

  return cardinality(v_ids);
end;
$$;

-- ---------- RF-17 · Postularse: solo antes de que empiece el servicio ----------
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
  if v_conv.estado <> 'ACTIVA' or public.convocatoria_iniciada(v_conv.fecha, v_conv.hora_inicio) then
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

-- ---------- RF-20 · Seleccionar o descartar: hasta que termine el servicio ----------
create or replace function public.decidir_postulacion(p_postulacion bigint, p_seleccionar boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.postulacion;
  v_conv public.convocatoria;
  v_empresa text;
begin
  select * into v_post from public.postulacion p where p.id = p_postulacion for update;
  if not found then
    raise exception 'La postulación no existe.';
  end if;
  select * into v_conv from public.convocatoria c where c.id = v_post.id_convocatoria for update;
  if v_conv.id_empresa is distinct from public.mi_empresa() then
    raise exception 'Esta postulación no pertenece a tu empresa.';
  end if;
  if v_conv.estado in ('CANCELADA', 'FINALIZADA') or public.convocatoria_terminada(v_conv.fecha, v_conv.hora_fin) then
    raise exception 'La convocatoria ya finalizó o fue revocada: no se pueden tomar más decisiones.';
  end if;
  if v_post.estado <> 'EN_REVISION' then
    raise exception 'Este candidato ya tiene una decisión.';
  end if;
  if v_post.respuesta_trabajador = 'PENDIENTE' then
    raise exception 'El trabajador aún no responde la asignación directa.';
  end if;
  select e.razon_social into v_empresa from public.empresa e where e.id = v_conv.id_empresa;

  if p_seleccionar then
    if v_conv.plazas_disponibles = 0 then
      raise exception 'No quedan plazas disponibles en esta convocatoria.';
    end if;
    update public.postulacion set estado = 'SELECCIONADO', updated_at = now() where id = p_postulacion;
    update public.convocatoria
       set plazas_disponibles = plazas_disponibles - 1,
           estado = case when plazas_disponibles - 1 = 0 then 'CERRADA'::public.estado_convocatoria else estado end
     where id = v_conv.id;
    perform public.notificar(v_post.id_trabajador, 'SELECCIONADO',
      format('¡%s te seleccionó para «%s»!', v_empresa, v_conv.titulo));
  else
    update public.postulacion set estado = 'NO_SELECCIONADO', updated_at = now() where id = p_postulacion;
    perform public.notificar(v_post.id_trabajador, 'NO_SELECCIONADO',
      format('No fuiste seleccionado para «%s». ¡Sigue intentando!', v_conv.titulo));
  end if;
end;
$$;

-- ---------- RF-21 · Asignación directa: solo antes de que empiece el servicio ----------
create or replace function public.asignar_directamente(p_convocatoria bigint, p_trabajador uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.convocatoria;
  v_post public.postulacion;
  v_empresa text;
begin
  select * into v_conv from public.convocatoria c where c.id = p_convocatoria for update;
  if not found or v_conv.id_empresa is distinct from public.mi_empresa() then
    raise exception 'La convocatoria no pertenece a tu empresa.';
  end if;
  if v_conv.estado <> 'ACTIVA' or public.convocatoria_iniciada(v_conv.fecha, v_conv.hora_inicio) then
    raise exception 'La convocatoria ya no está activa: el servicio ya comenzó, finalizó o fue revocado.';
  end if;
  if v_conv.plazas_disponibles = 0 then
    raise exception 'No quedan plazas disponibles en esta convocatoria.';
  end if;
  if not exists (select 1 from public.trabajador t where t.id = p_trabajador) then
    raise exception 'El trabajador no existe.';
  end if;

  select * into v_post from public.postulacion p
  where p.id_convocatoria = p_convocatoria and p.id_trabajador = p_trabajador
  for update;
  if found then
    if v_post.estado <> 'EN_REVISION' then
      raise exception 'Este trabajador ya tiene una decisión en la convocatoria.';
    end if;
    if v_post.respuesta_trabajador = 'PENDIENTE' then
      raise exception 'Ya enviaste una asignación a este trabajador.';
    end if;
    update public.postulacion
       set origen = 'ASIGNACION_DIRECTA', respuesta_trabajador = 'PENDIENTE', updated_at = now()
     where id = v_post.id;
  else
    insert into public.postulacion (id_convocatoria, id_trabajador, origen, respuesta_trabajador)
    values (p_convocatoria, p_trabajador, 'ASIGNACION_DIRECTA', 'PENDIENTE');
  end if;

  select e.razon_social into v_empresa from public.empresa e where e.id = v_conv.id_empresa;
  perform public.notificar(p_trabajador, 'ASIGNACION_DIRECTA',
    format('%s te asignó directamente a «%s». Acepta o rechaza la asignación.', v_empresa, v_conv.titulo));
  return jsonb_build_object('cruce_horario', public.cruce_horario(p_convocatoria, p_trabajador));
end;
$$;

-- ---------- RF-22 · Aceptar una asignación: solo antes de que empiece el servicio ----------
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
    if v_conv.estado in ('CANCELADA', 'FINALIZADA') or public.convocatoria_iniciada(v_conv.fecha, v_conv.hora_inicio) then
      raise exception 'El servicio de esta asignación ya comenzó o pasó.';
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

-- ---------- RF-23/24 · Calificar: solo cuando el servicio terminó ----------
create or replace function public.calificar(
  p_postulacion bigint,
  p_rol public.rol_evaluado,
  p_puntualidad integer,
  p_eficiencia integer,
  p_actitud integer,
  p_comentario text default null
)
returns numeric
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_post public.postulacion;
  v_conv public.convocatoria;
  v_trab public.trabajador;
  v_empresa text;
  v_puntaje numeric;
  v_nueva_empresa boolean;
begin
  if p_puntualidad not between 1 and 5 or p_eficiencia not between 1 and 5 or p_actitud not between 1 and 5 then
    raise exception 'Cada criterio se califica de 1 a 5.';
  end if;
  select * into v_post from public.postulacion p where p.id = p_postulacion for update;
  if not found then
    raise exception 'La postulación no existe.';
  end if;
  select * into v_conv from public.convocatoria c where c.id = v_post.id_convocatoria;
  if v_conv.id_empresa is distinct from public.mi_empresa() then
    raise exception 'Solo la empresa convocante puede calificar este servicio.';
  end if;
  if v_post.estado <> 'SELECCIONADO' then
    raise exception 'Solo se califica a trabajadores seleccionados.';
  end if;
  if not public.convocatoria_terminada(v_conv.fecha, v_conv.hora_fin) then
    raise exception 'Podrás calificar cuando termine el servicio.';
  end if;
  if exists (select 1 from public.calificacion k where k.id_postulacion = p_postulacion) then
    raise exception 'Este trabajador ya tiene una evaluación para esta convocatoria.';
  end if;

  insert into public.calificacion (id_postulacion, evaluador, rol_evaluado, puntualidad, eficiencia, actitud, comentario)
  values (p_postulacion, auth.uid(), p_rol, p_puntualidad, p_eficiencia, p_actitud, nullif(trim(p_comentario), ''))
  returning puntaje into v_puntaje;

  select e.razon_social into v_empresa from public.empresa e where e.id = v_conv.id_empresa;
  select * into v_trab from public.trabajador t where t.id = v_post.id_trabajador for update;
  v_nueva_empresa := not exists (
    select 1 from public.historial_laboral h where h.id_trabajador = v_trab.id and h.empresa = v_empresa
  );

  update public.trabajador t set
    trabajos_realizados = v_trab.trabajos_realizados + 1,
    calificacion_global = round((v_trab.calificacion_global * v_trab.trabajos_realizados + v_puntaje)
                                / (v_trab.trabajos_realizados + 1), 2),
    puntualidad_pct = round((v_trab.puntualidad_pct * v_trab.trabajos_realizados + p_puntualidad * 20)
                            / (v_trab.trabajos_realizados + 1), 2),
    reputacion_logistica = case when p_rol = 'LOGISTICA'
      then round((v_trab.reputacion_logistica * v_trab.calificaciones_logistica + v_puntaje)
                 / (v_trab.calificaciones_logistica + 1), 2)
      else v_trab.reputacion_logistica end,
    calificaciones_logistica = v_trab.calificaciones_logistica + case when p_rol = 'LOGISTICA' then 1 else 0 end,
    reputacion_coordinador = case when p_rol = 'COORDINADOR'
      then round((v_trab.reputacion_coordinador * v_trab.calificaciones_coordinador + v_puntaje)
                 / (v_trab.calificaciones_coordinador + 1), 2)
      else v_trab.reputacion_coordinador end,
    calificaciones_coordinador = v_trab.calificaciones_coordinador + case when p_rol = 'COORDINADOR' then 1 else 0 end,
    empresas_colaboradoras = v_trab.empresas_colaboradoras + case when v_nueva_empresa then 1 else 0 end
  where t.id = v_trab.id;

  insert into public.historial_laboral
    (id_trabajador, id_convocatoria, evento, empresa, categoria, funcion, fecha, remuneracion, calificacion, rol)
  values (
    v_trab.id, v_conv.id, v_conv.titulo, v_empresa, v_conv.categoria,
    case p_rol when 'LOGISTICA' then 'Logística' else 'Coordinación' end,
    v_conv.fecha, v_conv.remuneracion, v_puntaje, p_rol
  );

  perform public.notificar(v_trab.id, 'CALIFICACION',
    format('%s calificó tu servicio en «%s» con %s ★.', v_empresa, v_conv.titulo, to_char(v_puntaje, 'FM0.0')));
  return v_puntaje;
end;
$$;

-- ---------- RF-13/14 · Publicar o editar: el inicio debe ser futuro ----------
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
    if public.convocatoria_iniciada(p_fecha, p_hora_inicio) then
      raise exception 'La fecha y la hora de inicio deben ser posteriores al momento actual.';
    end if;
    insert into public.convocatoria
      (id_empresa, creada_por, titulo, categoria, ubicacion, fecha, hora_inicio, hora_fin,
       plazas_totales, plazas_disponibles, remuneracion, descripcion)
    values
      (v_empresa, auth.uid(), trim(p_titulo), p_categoria, trim(p_ubicacion), p_fecha, p_hora_inicio, p_hora_fin,
       p_plazas, p_plazas, p_remuneracion, trim(p_descripcion))
    returning id into v_id;

    select e.razon_social into v_razon_social from public.empresa e where e.id = v_empresa;
    insert into public.notificacion (id_usuario, tipo, mensaje)
    select t.id, 'NUEVA_CONVOCATORIA', format('%s publicó «%s».', v_razon_social, trim(p_titulo))
    from public.trabajador t;
  else
    select * into v_conv from public.convocatoria c where c.id = p_id for update;
    if not found or v_conv.id_empresa <> v_empresa then
      raise exception 'La convocatoria no pertenece a tu empresa.';
    end if;
    if v_conv.estado in ('CANCELADA', 'FINALIZADA') then
      raise exception 'Esta convocatoria ya no se puede editar.';
    end if;
    if public.convocatoria_iniciada(v_conv.fecha, v_conv.hora_inicio) then
      raise exception 'El servicio ya comenzó: la convocatoria no se puede editar.';
    end if;
    if public.convocatoria_iniciada(p_fecha, p_hora_inicio) then
      raise exception 'La nueva fecha y hora de inicio deben ser posteriores al momento actual.';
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

-- ---------- Superadmin: "activas" = abiertas y sin terminar ----------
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
    'convocatorias_activas', (select count(*) from public.convocatoria c
                              where c.estado = 'ACTIVA' and not public.convocatoria_terminada(c.fecha, c.hora_fin)),
    'convocatorias', (select count(*) from public.convocatoria),
    'postulaciones', (select count(*) from public.postulacion),
    'seleccionados', (select count(*) from public.postulacion p where p.estado = 'SELECCIONADO')
  );
end;
$$;

-- ---------- Permisos ----------
revoke execute on function public.finalizar_convocatorias_vencidas() from public, anon, authenticated;
revoke execute on function public.ahora_colombia() from public, anon;
revoke execute on function public.convocatoria_iniciada(date, time) from public, anon;
revoke execute on function public.convocatoria_terminada(date, time) from public, anon;
grant execute on function public.ahora_colombia() to authenticated;
grant execute on function public.convocatoria_iniciada(date, time) to authenticated;
grant execute on function public.convocatoria_terminada(date, time) to authenticated;

-- ---------- Programación: cada 5 minutos ----------
select cron.unschedule(j.jobid) from cron.job j where j.jobname = 'finalizar-convocatorias';
select cron.schedule('finalizar-convocatorias', '*/5 * * * *', $$select public.finalizar_convocatorias_vencidas()$$);

-- Se ponen al día las convocatorias que ya terminaron
select public.finalizar_convocatorias_vencidas();

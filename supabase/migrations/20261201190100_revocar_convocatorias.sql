-- =====================================================================
-- Smart Logistics · 06 · Revocar convocatorias
-- Cualquier coordinador de una empresa aprobada puede revocar una
-- convocatoria de su empresa, con motivo obligatorio, mientras el servicio
-- no haya comenzado. El superadmin también puede hacerlo (moderación).
-- Al revocar:
--   · la convocatoria pasa a CANCELADA y queda bloqueada para cambios;
--   · las postulaciones en revisión, las asignaciones pendientes y los
--     seleccionados pasan a REVOCADA (se libera la agenda del trabajador);
--   · se notifica a cada postulante afectado y al resto de coordinadores.
-- =====================================================================

-- ---------- Trazabilidad: la revocación queda descrita en el historial ----------
create or replace function public.registrar_traza()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.postulacion_evento (id_postulacion, estado_anterior, estado_nuevo, detalle, responsable)
    values (
      new.id, null, new.estado::text,
      case when new.origen = 'ASIGNACION_DIRECTA' then 'Asignación directa' else 'Postulación' end,
      auth.uid()
    );
  elsif new.estado is distinct from old.estado
     or new.origen is distinct from old.origen
     or new.respuesta_trabajador is distinct from old.respuesta_trabajador then
    insert into public.postulacion_evento (id_postulacion, estado_anterior, estado_nuevo, detalle, responsable)
    values (
      new.id, old.estado::text, new.estado::text,
      nullif(concat_ws(' · ',
        case when new.estado::text = 'REVOCADA' then 'Convocatoria revocada' end,
        case when new.origen is distinct from old.origen then 'Asignación directa' end,
        case when new.respuesta_trabajador is distinct from old.respuesta_trabajador and new.respuesta_trabajador is not null
             then 'Respuesta del trabajador: ' || new.respuesta_trabajador::text end,
        new.motivo_rechazo
      ), ''),
      auth.uid()
    );
  end if;
  return null;
end;
$$;

-- ---------- Una convocatoria revocada ya no se modifica ----------
-- Solo se permite el contador de candidatos (lo mantiene un trigger cuando
-- se borra la cuenta de un trabajador).
create function public.convocatoria_revocada_inmutable()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if old.estado = 'CANCELADA'
     and (to_jsonb(new) - 'candidatos') is distinct from (to_jsonb(old) - 'candidatos') then
    raise exception 'Esta convocatoria fue revocada y no se puede modificar.';
  end if;
  return new;
end;
$$;

create trigger convocatoria_revocada_sin_cambios
  before update on public.convocatoria
  for each row execute function public.convocatoria_revocada_inmutable();

-- ---------- Lógica común (no expuesta a la API) ----------
create function public.revocar_convocatoria_interna(p_convocatoria bigint, p_motivo text, p_por_plataforma boolean)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.convocatoria;
  v_motivo text := nullif(trim(p_motivo), '');
  v_empresa text;
  v_ahora time := (now() at time zone 'America/Bogota')::time;
  v_seleccionados integer;
  v_en_revision integer;
  v_aviso text;
begin
  select * into v_conv from public.convocatoria c where c.id = p_convocatoria for update;
  if not found then
    raise exception 'La convocatoria no existe.';
  end if;
  if v_conv.estado = 'CANCELADA' then
    raise exception 'Esta convocatoria ya fue revocada.';
  end if;
  if v_conv.fecha < public.hoy() or (v_conv.fecha = public.hoy() and v_ahora >= v_conv.hora_inicio) then
    raise exception 'El servicio ya comenzó o finalizó: esta convocatoria no se puede revocar.';
  end if;
  if v_motivo is null then
    raise exception 'Indica el motivo de la revocación: los postulantes lo verán.';
  end if;
  if length(v_motivo) > 500 then
    raise exception 'El motivo no puede superar 500 caracteres.';
  end if;

  select e.razon_social into v_empresa from public.empresa e where e.id = v_conv.id_empresa;
  select count(*) filter (where p.estado = 'SELECCIONADO'),
         count(*) filter (where p.estado = 'EN_REVISION')
    into v_seleccionados, v_en_revision
  from public.postulacion p
  where p.id_convocatoria = p_convocatoria;

  update public.convocatoria set
    estado = 'CANCELADA',
    motivo_cancelacion = v_motivo,
    cancelada_por = case when p_por_plataforma then null else auth.uid() end,
    cancelada_en = now(),
    revocada_por_plataforma = p_por_plataforma
  where id = p_convocatoria;

  update public.postulacion p set
    estado = 'REVOCADA',
    respuesta_trabajador = case when p.respuesta_trabajador = 'PENDIENTE' then null else p.respuesta_trabajador end,
    updated_at = now()
  where p.id_convocatoria = p_convocatoria
    and p.estado in ('EN_REVISION', 'SELECCIONADO');

  -- Aviso a cada trabajador afectado
  v_aviso := format('%s revocó la convocatoria «%s» del %s. Motivo: %s',
    case when p_por_plataforma then 'Smart Logistics' else v_empresa end,
    v_conv.titulo, to_char(v_conv.fecha, 'DD/MM/YYYY'), v_motivo);
  insert into public.notificacion (id_usuario, tipo, mensaje)
  select p.id_trabajador, 'CONVOCATORIA_REVOCADA', v_aviso
  from public.postulacion p
  where p.id_convocatoria = p_convocatoria and p.estado = 'REVOCADA';

  -- Aviso al equipo de la empresa (menos a quien revocó)
  insert into public.notificacion (id_usuario, tipo, mensaje)
  select c.id, 'CONVOCATORIA_REVOCADA',
         format('«%s» fue revocada%s. Motivo: %s', v_conv.titulo,
                case when p_por_plataforma then ' por Smart Logistics' else '' end, v_motivo)
  from public.coordinador c
  where c.id_empresa = v_conv.id_empresa and c.id is distinct from auth.uid();

  return jsonb_build_object(
    'titulo', v_conv.titulo,
    'empresa', v_empresa,
    'seleccionados', v_seleccionados,
    'en_revision', v_en_revision,
    'notificados', v_seleccionados + v_en_revision
  );
end;
$$;

-- ---------- RF · La empresa revoca una de sus convocatorias ----------
create function public.revocar_convocatoria(p_convocatoria bigint, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa();
begin
  if v_empresa is null then
    raise exception 'Solo un coordinador de una empresa habilitada puede revocar convocatorias.';
  end if;
  if not exists (
    select 1 from public.convocatoria c where c.id = p_convocatoria and c.id_empresa = v_empresa
  ) then
    raise exception 'La convocatoria no pertenece a tu empresa.';
  end if;
  return public.revocar_convocatoria_interna(p_convocatoria, p_motivo, false);
end;
$$;

-- ---------- Superadmin · Revocación por moderación ----------
create function public.admin_revocar_convocatoria(p_convocatoria bigint, p_motivo text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_resultado jsonb;
begin
  perform public.exigir_superadmin();
  v_resultado := public.revocar_convocatoria_interna(p_convocatoria, p_motivo, true);
  perform public.auditar('CONVOCATORIA_REVOCADA', 'convocatoria', p_convocatoria::text, jsonb_build_object(
    'titulo', v_resultado ->> 'titulo',
    'razon_social', v_resultado ->> 'empresa',
    'motivo', trim(p_motivo),
    'notificados', v_resultado -> 'notificados'
  ));
  return v_resultado;
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.convocatoria_revocada_inmutable() from public, anon, authenticated;
revoke execute on function public.revocar_convocatoria_interna(bigint, text, boolean) from public, anon, authenticated;
revoke execute on function public.revocar_convocatoria(bigint, text) from public, anon;
revoke execute on function public.admin_revocar_convocatoria(bigint, text) from public, anon;

grant execute on function public.revocar_convocatoria(bigint, text) to authenticated;
grant execute on function public.admin_revocar_convocatoria(bigint, text) to authenticated;

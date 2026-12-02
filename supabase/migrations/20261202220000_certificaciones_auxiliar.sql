-- =====================================================================
-- Smart Logistics · 11 · Certificaciones del auxiliar logístico
--
-- El auxiliar carga sus certificaciones (alturas, alimentos, montacargas…)
-- con el archivo de soporte. No pasan por revisión: cuentan mientras estén
-- vigentes. Sirven para destacarlo ante las empresas (sello, filtro y
-- orden) y la empresa puede exigir una o varias en una convocatoria: solo
-- se postula quien las tenga vigentes en la fecha del servicio.
--
-- Los archivos van en el bucket privado "certificaciones/{trabajador}/".
-- Los ve su dueño, el superadmin y las empresas con las que el auxiliar
-- tiene una postulación o asignación (con enlaces firmados temporales).
-- =====================================================================

-- ---------- Catálogo de tipos ----------
create table public.catalogo_certificacion (
  codigo text primary key,
  nombre text not null unique,
  icono text not null default '🎓',
  orden integer not null default 0
);
comment on table public.catalogo_certificacion is 'Tipos de certificación. Las empresas solo pueden exigir tipos distintos de OTRA.';

insert into public.catalogo_certificacion (codigo, nombre, icono, orden) values
  ('ALTURAS', 'Trabajo seguro en alturas', '🪜', 1),
  ('ALIMENTOS', 'Manipulación de alimentos', '🍽️', 2),
  ('MONTACARGAS', 'Operación de montacargas', '🚜', 3),
  ('LICENCIA_CONDUCCION', 'Licencia de conducción', '🚚', 4),
  ('PRIMEROS_AUXILIOS', 'Primeros auxilios', '⛑️', 5),
  ('BRIGADA_EMERGENCIAS', 'Brigada de emergencias', '🧯', 6),
  ('MERCANCIAS_PELIGROSAS', 'Manejo de mercancías peligrosas', '⚠️', 7),
  ('OTRA', 'Otra certificación', '🎓', 99);

alter table public.catalogo_certificacion enable row level security;
revoke all on public.catalogo_certificacion from anon, authenticated;
grant select on public.catalogo_certificacion to authenticated;
create policy "Catálogo de certificaciones visible" on public.catalogo_certificacion
  for select to authenticated using (true);

-- ---------- Certificaciones del auxiliar ----------
create table public.certificacion (
  id bigint generated always as identity primary key,
  id_trabajador uuid not null references public.trabajador (id) on delete cascade,
  tipo text not null references public.catalogo_certificacion (codigo),
  nombre text not null check (length(trim(nombre)) between 3 and 100),
  entidad text not null check (length(trim(entidad)) between 2 and 120),
  fecha_expedicion date not null,
  fecha_vencimiento date check (fecha_vencimiento is null or fecha_vencimiento >= fecha_expedicion),
  ruta text not null unique,
  nombre_archivo text not null,
  tamano_bytes integer not null check (tamano_bytes > 0),
  created_at timestamptz not null default now()
);
comment on table public.certificacion is 'Certificaciones declaradas por el auxiliar, sin revisión. Cuentan mientras estén vigentes.';
create index certificacion_id_trabajador_idx on public.certificacion (id_trabajador);
create index certificacion_tipo_idx on public.certificacion (tipo);

-- ¿La empresa del coordinador actual tiene (o tuvo) a este trabajador en
-- alguna convocatoria? Recibe texto para usarse sin conversiones en las
-- políticas de Storage, donde la carpeta es un texto.
create function public.empresa_conoce_trabajador(p_trabajador text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.postulacion p
    join public.convocatoria c on c.id = p.id_convocatoria
    where p.id_trabajador::text = p_trabajador
      and c.id_empresa = public.mi_empresa()
  );
$$;

alter table public.certificacion enable row level security;
revoke all on public.certificacion from anon, authenticated;
grant select on public.certificacion to authenticated;
-- Los datos (no los archivos) los ven las empresas habilitadas para
-- destacar y ordenar candidatos, también al asignar directamente.
create policy "Dueño, empresas habilitadas y superadmin ven las certificaciones" on public.certificacion
  for select to authenticated using (
    id_trabajador = (select auth.uid())
    or (select public.mi_empresa()) is not null
    or (select public.es_superadmin())
  );

-- Bucket privado: PDF, JPG o PNG de hasta 5 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('certificaciones', 'certificaciones', false, 5242880, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "Dueño, empresas con postulación y superadmin leen certificaciones" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'certificaciones'
    and (
      (storage.foldername(name))[1] = (select auth.uid())::text
      or public.empresa_conoce_trabajador((storage.foldername(name))[1])
      or (select public.es_superadmin())
    )
  );
create policy "El auxiliar sube sus certificaciones" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'certificaciones' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "El auxiliar borra sus certificaciones" on storage.objects
  for delete to authenticated
  using (bucket_id = 'certificaciones' and (storage.foldername(name))[1] = (select auth.uid())::text);

-- El auxiliar registra una certificación recién subida al bucket
create function public.registrar_certificacion(
  p_tipo text,
  p_nombre text,
  p_entidad text,
  p_fecha_expedicion date,
  p_fecha_vencimiento date,
  p_ruta text,
  p_nombre_archivo text,
  p_tamano_bytes integer
)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tipo public.catalogo_certificacion;
  v_nombre text := nullif(trim(coalesce(p_nombre, '')), '');
  v_entidad text := nullif(trim(coalesce(p_entidad, '')), '');
  v_id bigint;
begin
  if not exists (select 1 from public.trabajador t where t.id = auth.uid()) then
    raise exception 'Solo una cuenta de trabajador puede cargar certificaciones.';
  end if;
  select * into v_tipo from public.catalogo_certificacion k where k.codigo = p_tipo;
  if not found then
    raise exception 'Elige el tipo de certificación.';
  end if;
  if v_tipo.codigo = 'OTRA' and v_nombre is null then
    raise exception 'Escribe el nombre de la certificación.';
  end if;
  v_nombre := coalesce(v_nombre, v_tipo.nombre);
  if length(v_nombre) < 3 or length(v_nombre) > 100 then
    raise exception 'El nombre de la certificación debe tener entre 3 y 100 caracteres.';
  end if;
  if v_entidad is null or length(v_entidad) < 2 or length(v_entidad) > 120 then
    raise exception 'Indica la entidad que expidió la certificación.';
  end if;
  if p_fecha_expedicion is null then
    raise exception 'Indica la fecha de expedición.';
  end if;
  if p_fecha_expedicion > public.hoy() then
    raise exception 'La fecha de expedición no puede ser futura.';
  end if;
  if p_fecha_vencimiento is not null and p_fecha_vencimiento < p_fecha_expedicion then
    raise exception 'La fecha de vencimiento no puede ser anterior a la de expedición.';
  end if;
  if p_fecha_vencimiento is not null and p_fecha_vencimiento < public.hoy() then
    raise exception 'Esta certificación ya está vencida: carga una vigente.';
  end if;
  if p_ruta is null or p_ruta not like auth.uid()::text || '/%' then
    raise exception 'La ruta del archivo no es válida.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'certificaciones' and o.name = p_ruta) then
    raise exception 'No encontramos el archivo cargado. Inténtalo de nuevo.';
  end if;
  if (select count(*) from public.certificacion c where c.id_trabajador = auth.uid()) >= 15 then
    raise exception 'Puedes tener máximo 15 certificaciones. Elimina una que ya no uses.';
  end if;

  insert into public.certificacion
    (id_trabajador, tipo, nombre, entidad, fecha_expedicion, fecha_vencimiento, ruta, nombre_archivo, tamano_bytes)
  values
    (auth.uid(), v_tipo.codigo, v_nombre, v_entidad, p_fecha_expedicion, p_fecha_vencimiento, p_ruta,
     left(coalesce(nullif(trim(p_nombre_archivo), ''), 'certificado'), 200), p_tamano_bytes)
  returning id into v_id;
  return v_id;
end;
$$;

-- El auxiliar elimina una certificación; devuelve la ruta para que el
-- navegador borre el archivo (Storage no permite borrarlo desde SQL).
create function public.eliminar_certificacion(p_id bigint)
returns text
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ruta text;
begin
  delete from public.certificacion c
  where c.id = p_id and c.id_trabajador = auth.uid()
  returning c.ruta into v_ruta;
  if v_ruta is null then
    raise exception 'La certificación no existe.';
  end if;
  return v_ruta;
end;
$$;

-- ---------- Certificaciones exigidas por una convocatoria ----------
create table public.convocatoria_certificacion (
  id_convocatoria bigint not null references public.convocatoria (id) on delete cascade,
  tipo text not null references public.catalogo_certificacion (codigo),
  primary key (id_convocatoria, tipo)
);
comment on table public.convocatoria_certificacion is 'Certificaciones que el auxiliar debe tener vigentes para postularse.';
create index convocatoria_certificacion_tipo_idx on public.convocatoria_certificacion (tipo);

alter table public.convocatoria_certificacion enable row level security;
revoke all on public.convocatoria_certificacion from anon, authenticated;
grant select on public.convocatoria_certificacion to authenticated;
-- Visible para quien puede ver la convocatoria (aplica su propia RLS)
create policy "Requisitos visibles con la convocatoria" on public.convocatoria_certificacion
  for select to authenticated using (
    exists (select 1 from public.convocatoria c where c.id = id_convocatoria)
  );

-- Nombres de las certificaciones exigidas que el trabajador no tiene
-- vigentes en la fecha del servicio (null si cumple todas).
create function public.certificaciones_faltantes(p_convocatoria bigint, p_trabajador uuid)
returns text
language sql
stable
security definer
set search_path = ''
as $$
  select string_agg(k.nombre, ', ' order by k.orden)
  from public.convocatoria_certificacion cc
  join public.convocatoria c on c.id = cc.id_convocatoria
  join public.catalogo_certificacion k on k.codigo = cc.tipo
  where cc.id_convocatoria = p_convocatoria
    and not exists (
      select 1 from public.certificacion x
      where x.id_trabajador = p_trabajador
        and x.tipo = cc.tipo
        and (x.fecha_vencimiento is null or x.fecha_vencimiento >= c.fecha)
    );
$$;

-- ---------- RF-17 · Postularse: ahora exige las certificaciones ----------
create or replace function public.postularse(p_convocatoria bigint)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.convocatoria;
  v_id bigint;
  v_faltan text;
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
  v_faltan := public.certificaciones_faltantes(p_convocatoria, auth.uid());
  if v_faltan is not null then
    raise exception 'Esta convocatoria exige certificación vigente en: %. Agrégala en Mi perfil para postularte.', v_faltan;
  end if;

  insert into public.postulacion (id_convocatoria, id_trabajador)
  values (p_convocatoria, auth.uid())
  returning id into v_id;

  perform public.notificar_empresa(v_conv.id_empresa, 'NUEVA_POSTULACION',
    format('Nuevo candidato para «%s».', v_conv.titulo));
  return v_id;
end;
$$;

-- ---------- RF-13/14 · Publicar o editar con certificaciones exigidas ----------
drop function public.guardar_convocatoria(bigint, text, public.categoria_convocatoria, text, date, time, time, integer, integer, text, text[]);

create function public.guardar_convocatoria(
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
  p_requisitos text[] default '{}',
  p_certificaciones text[] default '{}'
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
  v_certificaciones text[] := array(select distinct unnest(coalesce(p_certificaciones, '{}'::text[])));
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
  if exists (
    select 1 from unnest(v_certificaciones) as t(codigo)
    where t.codigo = 'OTRA'
       or not exists (select 1 from public.catalogo_certificacion k where k.codigo = t.codigo)
  ) then
    raise exception 'Una de las certificaciones exigidas no es válida.';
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
    delete from public.convocatoria_certificacion cc where cc.id_convocatoria = p_id;
    v_id := p_id;
  end if;

  foreach v_requisito in array coalesce(p_requisitos, '{}'::text[]) loop
    v_requisito := trim(v_requisito);
    continue when v_requisito = '';
    v_orden := v_orden + 1;
    insert into public.requisito (id_convocatoria, descripcion, orden) values (v_id, v_requisito, v_orden);
  end loop;

  insert into public.convocatoria_certificacion (id_convocatoria, tipo)
  select v_id, t.codigo from unnest(v_certificaciones) as t(codigo);
  return v_id;
end;
$$;

-- ---------- Permisos de ejecución ----------
revoke execute on function public.empresa_conoce_trabajador(text) from public, anon;
revoke execute on function public.certificaciones_faltantes(bigint, uuid) from public, anon, authenticated;
revoke execute on function public.registrar_certificacion(text, text, text, date, date, text, text, integer) from public, anon;
revoke execute on function public.eliminar_certificacion(bigint) from public, anon;
revoke execute on function public.guardar_convocatoria(bigint, text, public.categoria_convocatoria, text, date, time, time, integer, integer, text, text[], text[]) from public, anon;

grant execute on function public.empresa_conoce_trabajador(text) to authenticated;
grant execute on function public.registrar_certificacion(text, text, text, date, date, text, text, integer) to authenticated;
grant execute on function public.eliminar_certificacion(bigint) to authenticated;
grant execute on function public.guardar_convocatoria(bigint, text, public.categoria_convocatoria, text, date, time, time, integer, integer, text, text[], text[]) to authenticated;

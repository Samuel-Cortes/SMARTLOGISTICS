-- =====================================================================
-- Smart Logistics · 10 · Perfil de la empresa y verificación documental
--
-- Validación ≠ verificación:
--   · VALIDACIÓN (migración 04): el superadmin habilita a la empresa para
--     operar en la plataforma.
--   · VERIFICACIÓN (esta migración): la empresa carga sus documentos legales,
--     el superadmin revisa cada uno, y cuando los tres requeridos están
--     APROBADOS la empresa recibe el sello "Verificada".
--
-- Documentos requeridos: RUT, certificado de Cámara de Comercio (expedido
-- hace 30 días o menos) y cédula del representante legal.
-- El titular edita el perfil y carga los documentos; todo el equipo ve el
-- estado. Los archivos van a un bucket PRIVADO: solo los ven el equipo de la
-- empresa y el superadmin (con enlaces firmados temporales).
-- =====================================================================

-- ---------- Perfil ----------
alter table public.empresa
  add column logo_url text,
  add column direccion text,
  add column sitio_web text;

-- El titular edita los datos de su empresa. Con la empresa verificada, la
-- razón social y el NIT quedan bloqueados (identidad legal ya revisada).
create function public.actualizar_perfil_empresa(
  p_razon_social text,
  p_nit text,
  p_sector text,
  p_ciudad text,
  p_telefono text,
  p_correo text,
  p_direccion text default null,
  p_sitio_web text default null,
  p_descripcion text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa public.empresa;
  v_nit text := nullif(regexp_replace(coalesce(p_nit, ''), '[\s.]', '', 'g'), '');
  v_sitio text := nullif(trim(p_sitio_web), '');
begin
  select * into v_empresa from public.empresa e where e.id = public.mi_empresa_como_titular() for update;
  if not found then
    raise exception 'Solo el titular de la empresa puede editar su perfil.';
  end if;
  if coalesce(trim(p_razon_social), '') = '' or coalesce(trim(p_sector), '') = ''
     or coalesce(trim(p_ciudad), '') = '' or coalesce(trim(p_telefono), '') = '' or coalesce(trim(p_correo), '') = '' then
    raise exception 'La razón social, el sector, la ciudad, el teléfono y el correo son obligatorios.';
  end if;
  if lower(trim(p_correo)) !~ '^[^\s@]+@[^\s@]+\.[^\s@]{2,}$' then
    raise exception 'Ingresa un correo de contacto válido.';
  end if;
  if length(regexp_replace(p_telefono, '\D', '', 'g')) < 7 then
    raise exception 'Ingresa un teléfono de contacto válido.';
  end if;
  if v_nit is not null and v_nit !~ '^[0-9]{6,10}(-[0-9])?$' then
    raise exception 'El NIT debe tener entre 6 y 10 dígitos y, si quieres, el dígito de verificación (por ejemplo 900123456-7).';
  end if;
  if v_nit is not null and exists (select 1 from public.empresa e where e.nit = v_nit and e.id <> v_empresa.id) then
    raise exception 'Ese NIT ya está registrado por otra empresa.';
  end if;
  if v_sitio is not null and v_sitio !~* '^https?://[^\s]+\.[^\s]{2,}$' then
    raise exception 'El sitio web debe empezar por https:// (por ejemplo https://miempresa.com).';
  end if;
  if length(coalesce(p_descripcion, '')) > 1000 then
    raise exception 'La descripción no puede superar 1000 caracteres.';
  end if;
  if v_empresa.verificada and (trim(p_razon_social) <> v_empresa.razon_social or v_nit is distinct from v_empresa.nit) then
    raise exception 'Tu empresa está verificada: la razón social y el NIT ya no se pueden cambiar.';
  end if;

  update public.empresa set
    razon_social = trim(p_razon_social),
    nit = v_nit,
    sector = trim(p_sector),
    ciudad = trim(p_ciudad),
    telefono = trim(p_telefono),
    correo = lower(trim(p_correo)),
    direccion = nullif(trim(p_direccion), ''),
    sitio_web = v_sitio,
    descripcion = nullif(trim(p_descripcion), '')
  where id = v_empresa.id;
end;
$$;

-- Logo (bucket público "logos", carpeta = id de la empresa)
create function public.actualizar_logo_empresa(p_url text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_como_titular();
begin
  if v_empresa is null then
    raise exception 'Solo el titular de la empresa puede cambiar el logo.';
  end if;
  if p_url is null or p_url not like 'https://%/storage/v1/object/public/logos/' || v_empresa || '/%' then
    raise exception 'La dirección del logo no es válida.';
  end if;
  update public.empresa set logo_url = p_url where id = v_empresa;
end;
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('logos', 'logos', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy "El titular sube el logo de su empresa" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'logos' and (storage.foldername(name))[1] = (select public.mi_empresa_como_titular())::text);
create policy "El titular reemplaza el logo de su empresa" on storage.objects
  for update to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select public.mi_empresa_como_titular())::text);
create policy "El titular borra el logo de su empresa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'logos' and (storage.foldername(name))[1] = (select public.mi_empresa_como_titular())::text);

-- ---------- Documentos legales ----------
create type public.tipo_documento_empresa as enum ('RUT', 'CAMARA_COMERCIO', 'CEDULA_REPRESENTANTE');
create type public.estado_documento as enum ('PENDIENTE', 'APROBADO', 'RECHAZADO');

create table public.documento_empresa (
  id bigint generated always as identity primary key,
  id_empresa bigint not null references public.empresa (id) on delete cascade,
  tipo public.tipo_documento_empresa not null,
  ruta text not null,
  nombre_archivo text not null,
  tamano_bytes integer not null check (tamano_bytes > 0),
  fecha_expedicion date,
  estado public.estado_documento not null default 'PENDIENTE',
  motivo_rechazo text,
  subido_por uuid references public.perfil (id) on delete set null,
  subido_en timestamptz not null default now(),
  revisado_en timestamptz,
  unique (id_empresa, tipo)
);
comment on table public.documento_empresa is 'Documento legal vigente de cada tipo por empresa. Una nueva carga lo reemplaza y vuelve a revisión.';
create index documento_empresa_subido_por_idx on public.documento_empresa (subido_por);
create index documento_empresa_estado_idx on public.documento_empresa (estado);

alter table public.documento_empresa enable row level security;
revoke all on public.documento_empresa from anon, authenticated;
grant select on public.documento_empresa to authenticated;
create policy "El equipo de la empresa y el superadmin ven los documentos" on public.documento_empresa
  for select to authenticated using (
    id_empresa = (select public.mi_empresa_registrada())
    or (select public.es_superadmin())
  );

-- Bucket privado de documentos: PDF, JPG o PNG de hasta 10 MB
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('documentos-empresa', 'documentos-empresa', false, 10485760, array['application/pdf', 'image/jpeg', 'image/png'])
on conflict (id) do nothing;

create policy "El equipo y el superadmin leen los documentos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'documentos-empresa'
    and (
      (storage.foldername(name))[1] = (select public.mi_empresa_registrada())::text
      or (select public.es_superadmin())
    )
  );
create policy "El titular sube documentos de su empresa" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'documentos-empresa' and (storage.foldername(name))[1] = (select public.mi_empresa_como_titular())::text);
create policy "El titular borra documentos de su empresa" on storage.objects
  for delete to authenticated
  using (bucket_id = 'documentos-empresa' and (storage.foldername(name))[1] = (select public.mi_empresa_como_titular())::text);

-- Sello: verificada solo con los tres documentos aprobados
create function public.recalcular_verificacion(p_empresa bigint)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_antes boolean;
  v_ahora boolean;
  v_nombre text;
begin
  select e.verificada, e.razon_social into v_antes, v_nombre from public.empresa e where e.id = p_empresa for update;
  v_ahora := (
    select count(distinct d.tipo) = 3
    from public.documento_empresa d
    where d.id_empresa = p_empresa and d.estado = 'APROBADO'
  );
  if v_ahora is distinct from v_antes then
    update public.empresa set verificada = v_ahora where id = p_empresa;
    perform public.notificar_empresa(p_empresa, 'VERIFICACION', case when v_ahora
      then format('¡%s ya es una empresa verificada! El sello aparece en tu perfil y en tus convocatorias.', v_nombre)
      else format('%s perdió temporalmente el sello de verificada: hay documentos por revisar o corregir.', v_nombre) end);
  end if;
  return v_ahora;
end;
$$;

-- El titular registra un documento recién subido al bucket
create function public.registrar_documento_empresa(
  p_tipo public.tipo_documento_empresa,
  p_ruta text,
  p_nombre_archivo text,
  p_tamano_bytes integer,
  p_fecha_expedicion date default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_empresa bigint := public.mi_empresa_como_titular();
begin
  if v_empresa is null then
    raise exception 'Solo el titular de la empresa puede cargar documentos legales.';
  end if;
  if p_ruta is null or p_ruta not like v_empresa || '/%' then
    raise exception 'La ruta del documento no es válida.';
  end if;
  if not exists (select 1 from storage.objects o where o.bucket_id = 'documentos-empresa' and o.name = p_ruta) then
    raise exception 'No encontramos el archivo cargado. Inténtalo de nuevo.';
  end if;
  if p_tipo = 'CAMARA_COMERCIO' then
    if p_fecha_expedicion is null then
      raise exception 'Indica la fecha de expedición del certificado de Cámara de Comercio.';
    end if;
    if p_fecha_expedicion > public.hoy() then
      raise exception 'La fecha de expedición no puede ser futura.';
    end if;
    if p_fecha_expedicion < public.hoy() - 30 then
      raise exception 'El certificado de Cámara de Comercio debe tener máximo 30 días de expedido. Descarga uno reciente.';
    end if;
  end if;

  insert into public.documento_empresa (id_empresa, tipo, ruta, nombre_archivo, tamano_bytes, fecha_expedicion, subido_por)
  values (v_empresa, p_tipo, p_ruta, left(coalesce(nullif(trim(p_nombre_archivo), ''), 'documento'), 200),
          p_tamano_bytes, case when p_tipo = 'CAMARA_COMERCIO' then p_fecha_expedicion end, auth.uid())
  on conflict (id_empresa, tipo) do update set
    ruta = excluded.ruta,
    nombre_archivo = excluded.nombre_archivo,
    tamano_bytes = excluded.tamano_bytes,
    fecha_expedicion = excluded.fecha_expedicion,
    estado = 'PENDIENTE',
    motivo_rechazo = null,
    subido_por = excluded.subido_por,
    subido_en = now(),
    revisado_en = null;

  perform public.recalcular_verificacion(v_empresa);
end;
$$;

-- ---------- Superadmin · Revisión de documentos ----------
create function public.admin_documentos(p_solo_pendientes boolean default true)
returns table (
  id bigint,
  id_empresa bigint,
  razon_social text,
  nit text,
  verificada boolean,
  tipo public.tipo_documento_empresa,
  ruta text,
  nombre_archivo text,
  tamano_bytes integer,
  fecha_expedicion date,
  estado public.estado_documento,
  motivo_rechazo text,
  subido_por text,
  subido_en timestamptz,
  revisado_en timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  perform public.exigir_superadmin();
  return query
    select d.id, d.id_empresa, e.razon_social, e.nit, e.verificada, d.tipo, d.ruta, d.nombre_archivo,
           d.tamano_bytes, d.fecha_expedicion, d.estado, d.motivo_rechazo,
           trim(pf.nombres || ' ' || pf.apellidos), d.subido_en, d.revisado_en
    from public.documento_empresa d
    join public.empresa e on e.id = d.id_empresa
    left join public.perfil pf on pf.id = d.subido_por
    where not coalesce(p_solo_pendientes, true)
       or d.id_empresa in (select x.id_empresa from public.documento_empresa x where x.estado = 'PENDIENTE')
    order by e.razon_social, d.tipo;
end;
$$;

-- Aprobar o rechazar (con motivo) un documento; un documento aprobado
-- también puede rechazarse después si se detecta un problema.
create function public.admin_revisar_documento(p_documento bigint, p_aprobar boolean, p_motivo text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_doc public.documento_empresa;
  v_motivo text := nullif(trim(p_motivo), '');
  v_nombre_tipo text;
  v_razon text;
  v_verificada boolean;
begin
  perform public.exigir_superadmin();
  select * into v_doc from public.documento_empresa d where d.id = p_documento for update;
  if not found then
    raise exception 'El documento no existe.';
  end if;
  if p_aprobar and v_doc.estado = 'APROBADO' then
    raise exception 'Este documento ya está aprobado.';
  end if;
  if not p_aprobar and v_motivo is null then
    raise exception 'Indica el motivo del rechazo: la empresa lo verá para corregir el documento.';
  end if;
  if v_motivo is not null and length(v_motivo) > 500 then
    raise exception 'El motivo no puede superar 500 caracteres.';
  end if;

  update public.documento_empresa set
    estado = case when p_aprobar then 'APROBADO'::public.estado_documento else 'RECHAZADO'::public.estado_documento end,
    motivo_rechazo = case when p_aprobar then null else v_motivo end,
    revisado_en = now()
  where id = p_documento;

  v_nombre_tipo := case v_doc.tipo
    when 'RUT' then 'el RUT'
    when 'CAMARA_COMERCIO' then 'el certificado de Cámara de Comercio'
    else 'la cédula del representante legal' end;
  select e.razon_social into v_razon from public.empresa e where e.id = v_doc.id_empresa;

  perform public.notificar_empresa(v_doc.id_empresa, 'VERIFICACION', case when p_aprobar
    then format('Aprobamos %s de %s.', v_nombre_tipo, v_razon)
    else format('Rechazamos %s de %s. Motivo: %s. Carga una versión corregida.', v_nombre_tipo, v_razon, rtrim(v_motivo, '.')) end);

  v_verificada := public.recalcular_verificacion(v_doc.id_empresa);

  perform public.auditar(case when p_aprobar then 'DOCUMENTO_APROBADO' else 'DOCUMENTO_RECHAZADO' end,
    'documento_empresa', p_documento::text, jsonb_build_object(
      'razon_social', v_razon, 'tipo', v_doc.tipo, 'motivo', v_motivo, 'verificada', v_verificada));
  return jsonb_build_object('verificada', v_verificada);
end;
$$;

-- Métricas: documentos por revisar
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
    'documentos_pendientes', (select count(*) from public.documento_empresa d where d.estado = 'PENDIENTE'),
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

-- ---------- Permisos de ejecución ----------
revoke execute on function public.recalcular_verificacion(bigint) from public, anon, authenticated;
revoke execute on function public.actualizar_perfil_empresa(text, text, text, text, text, text, text, text, text) from public, anon;
revoke execute on function public.actualizar_logo_empresa(text) from public, anon;
revoke execute on function public.registrar_documento_empresa(public.tipo_documento_empresa, text, text, integer, date) from public, anon;
revoke execute on function public.admin_documentos(boolean) from public, anon;
revoke execute on function public.admin_revisar_documento(bigint, boolean, text) from public, anon;

grant execute on function public.actualizar_perfil_empresa(text, text, text, text, text, text, text, text, text) to authenticated;
grant execute on function public.actualizar_logo_empresa(text) to authenticated;
grant execute on function public.registrar_documento_empresa(public.tipo_documento_empresa, text, text, integer, date) to authenticated;
grant execute on function public.admin_documentos(boolean) to authenticated;
grant execute on function public.admin_revisar_documento(bigint, boolean, text) to authenticated;

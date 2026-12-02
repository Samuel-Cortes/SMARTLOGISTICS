-- =====================================================================
-- Smart Logistics · 05 · Revocación de convocatorias (tipos y columnas)
-- Va en una migración aparte porque un valor nuevo de un enum no puede
-- usarse en la misma transacción en la que se crea.
-- =====================================================================

-- La postulación de una convocatoria revocada (estaba en revisión o el
-- trabajador ya estaba seleccionado). Distinto de NO_SELECCIONADO: el
-- trabajador no fue descartado, el servicio se canceló.
alter type public.estado_postulacion add value if not exists 'REVOCADA';

alter table public.convocatoria
  add column motivo_cancelacion text,
  add column cancelada_por uuid references public.perfil (id) on delete set null,
  add column cancelada_en timestamptz,
  add column revocada_por_plataforma boolean not null default false;

comment on column public.convocatoria.motivo_cancelacion is 'Motivo de la revocación; lo ven los postulantes.';
comment on column public.convocatoria.revocada_por_plataforma is 'true si la revocó el superadmin (moderación) y no la empresa.';

create index convocatoria_cancelada_por_idx on public.convocatoria (cancelada_por);

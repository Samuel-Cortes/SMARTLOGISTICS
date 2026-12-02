-- =====================================================================
-- Smart Logistics · 08 · Finalización automática (tipos y extensión)
-- Va aparte porque un valor nuevo de un enum no puede usarse en la misma
-- transacción en la que se crea.
-- =====================================================================

-- Una convocatoria cuyo servicio ya terminó (fecha + hora de fin pasadas)
alter type public.estado_convocatoria add value if not exists 'FINALIZADA';

-- Programador de tareas de Postgres (lo usa la migración 09)
create extension if not exists pg_cron with schema pg_catalog;

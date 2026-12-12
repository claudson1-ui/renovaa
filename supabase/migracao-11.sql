-- RENOVA - ATUALIZACAO 11: socio ausente (desativado por um periodo)
-- Rode DEPOIS da migracao-10.sql. Pode rodar mais de uma vez sem erro.

alter table public.app_settings
  add column if not exists socio1_ausente_desde date,
  add column if not exists socio1_volta date,
  add column if not exists socio2_ausente_desde date,
  add column if not exists socio2_volta date,
  add column if not exists ausente_modo text not null default 'guardar' check (ausente_modo in ('guardar', 'repassar'));

notify pgrst, 'reload schema';

-- RENOVA - ATUALIZACAO 5: custo estimado do orcamento (margem prevista x real)
-- Rode DEPOIS da migracao-4.sql. Pode rodar mais de uma vez sem erro.

alter table public.quotes
  add column if not exists custo_estimado numeric(12,2) check (custo_estimado is null or custo_estimado >= 0);

notify pgrst, 'reload schema';

-- RENOVA - ATUALIZACAO 10: contestador (conferir o caixa com a carteira)
-- Rode DEPOIS da migracao-9.sql. Pode rodar mais de uma vez sem erro.

-- 1. Historico de conferencias: o que o painel dizia x o que tinha de verdade
create table if not exists public.conferencias (
  id bigint generated always as identity primary key,
  data date not null default current_date,
  saldo_painel numeric(12,2) not null,
  saldo_real numeric(12,2) not null,
  diferenca numeric(12,2) not null,
  observacao text,
  status text not null default 'aberta' check (status in ('bateu', 'aberta', 'ajustada', 'lancada', 'resolvida')),
  ajuste_aplicado numeric(12,2),
  created_by_email text,
  created_at timestamptz not null default now()
);
create index if not exists idx_conferencias_data on public.conferencias (data desc, id desc);

-- 2. Lancamento contestado: marca e anotacao
alter table public.transactions add column if not exists contestado boolean not null default false;
alter table public.transactions add column if not exists contestacao text;

-- 3. Seguranca: so o dono (se a migracao 9 ja foi rodada); senao, quem esta logado
alter table public.conferencias enable row level security;
do $$
declare pol record; expr text;
begin
  for pol in select policyname from pg_policies where schemaname = 'public' and tablename = 'conferencias' loop
    execute format('drop policy %I on public.conferencias', pol.policyname);
  end loop;
  if to_regprocedure('public.is_owner()') is not null then expr := 'public.is_owner()'; else expr := 'true'; end if;
  execute format('create policy "Dono confere o caixa" on public.conferencias for all to authenticated using (%s) with check (%s)', expr, expr);
end $$;
grant select, insert, update, delete on public.conferencias to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4. Tempo real
do $$
begin
  if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'conferencias') then
    alter publication supabase_realtime add table public.conferencias;
  end if;
end $$;

notify pgrst, 'reload schema';

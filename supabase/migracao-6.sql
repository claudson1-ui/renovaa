-- RENOVA - ATUALIZACAO 6: diarias dos funcionarios por semana
-- Rode DEPOIS da migracao-5.sql. Pode rodar mais de uma vez sem erro.

-- 1. Funcionarios (ajudantes, pintores) e o valor da diaria de cada um
create table if not exists public.workers (
  id bigint generated always as identity primary key,
  nome text not null,
  valor_diaria numeric(12,2) not null check (valor_diaria > 0),
  ativo boolean not null default true,
  created_by_email text,
  created_at timestamptz not null default now()
);

-- 2. Dias trabalhados. O valor da diaria fica gravado no dia (mudar o valor depois nao altera o passado).
--    Quando a semana e fechada, o dia passa a apontar para a conta a pagar gerada (payable_id).
create table if not exists public.daily_logs (
  id bigint generated always as identity primary key,
  worker_id bigint not null references public.workers(id) on delete cascade,
  data date not null,
  obra text not null default 'Geral / Empresa',
  qtd numeric(3,1) not null default 1 check (qtd > 0 and qtd <= 2),
  valor_diaria numeric(12,2) not null check (valor_diaria > 0),
  payable_id bigint references public.payables(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now(),
  unique (worker_id, data, obra)
);

create index if not exists idx_daily_logs_data on public.daily_logs (data desc);

-- 3. Seguranca e permissoes
alter table public.workers enable row level security;
alter table public.daily_logs enable row level security;

drop policy if exists "Equipe autenticada gerencia funcionarios" on public.workers;
create policy "Equipe autenticada gerencia funcionarios"
  on public.workers for all to authenticated
  using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia diarias" on public.daily_logs;
create policy "Equipe autenticada gerencia diarias"
  on public.daily_logs for all to authenticated
  using (true) with check (true);

grant select, insert, update, delete on public.workers to authenticated;
grant select, insert, update, delete on public.daily_logs to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4. Tempo real
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'workers'
  ) then
    alter publication supabase_realtime add table public.workers;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'daily_logs'
  ) then
    alter publication supabase_realtime add table public.daily_logs;
  end if;
end $$;

notify pgrst, 'reload schema';

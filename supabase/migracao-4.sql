-- RENOVA - ATUALIZACAO 4: parcelas a receber (com cobranca pelo WhatsApp)
-- Rode DEPOIS da migracao-3.sql. Pode rodar mais de uma vez sem erro.

-- 1. Parcelas a receber dos clientes. Os recebimentos ficam em transactions (tipo receita).
create table if not exists public.receivables (
  id bigint generated always as identity primary key,
  cliente text not null,
  telefone text,
  obra text not null default 'Geral / Empresa',
  descricao text not null,
  valor numeric(12,2) not null check (valor > 0),
  vencimento date,
  quote_id bigint references public.quotes(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now()
);

create index if not exists idx_receivables_vencimento on public.receivables (vencimento);

alter table public.transactions
  add column if not exists receivable_id bigint references public.receivables(id) on delete set null;

-- 2. Seguranca e permissoes
alter table public.receivables enable row level security;

drop policy if exists "Equipe autenticada gerencia parcelas a receber" on public.receivables;
create policy "Equipe autenticada gerencia parcelas a receber"
  on public.receivables for all to authenticated
  using (true) with check (true);

grant select, insert, update, delete on public.receivables to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 3. Tempo real
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'receivables'
  ) then
    alter publication supabase_realtime add table public.receivables;
  end if;
end $$;

notify pgrst, 'reload schema';

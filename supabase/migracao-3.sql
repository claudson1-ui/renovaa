-- RENOVA - ATUALIZACAO 3: contas a pagar com pagamento parcial e caixa
-- Rode DEPOIS da migracao-2.sql. Pode rodar mais de uma vez sem erro.

-- 1. Configuracoes do caixa
alter table public.app_settings
  add column if not exists saldo_inicial numeric(12,2) not null default 0,
  add column if not exists reserva_meses numeric(4,1) not null default 1;

-- 2. Contas a pagar (funcionarios, fornecedores). Os pagamentos ficam em transactions.
create table if not exists public.payables (
  id bigint generated always as identity primary key,
  beneficiario text not null,
  descricao text not null,
  tipo text not null default 'contratado' check (tipo in ('contratado', 'ferramenta', 'operacional')),
  obra text not null default 'Geral / Empresa',
  valor_total numeric(12,2) not null check (valor_total > 0),
  vencimento date,
  created_by_email text,
  created_at timestamptz not null default now()
);

alter table public.transactions
  add column if not exists payable_id bigint references public.payables(id) on delete set null;

-- 3. Seguranca e permissoes
alter table public.payables enable row level security;

drop policy if exists "Equipe autenticada gerencia contas a pagar" on public.payables;
create policy "Equipe autenticada gerencia contas a pagar"
  on public.payables for all to authenticated
  using (true) with check (true);

grant select, insert, update, delete on public.payables to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 4. Tempo real
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'payables'
  ) then
    alter publication supabase_realtime add table public.payables;
  end if;
end $$;

notify pgrst, 'reload schema';

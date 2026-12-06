-- RENOVA - ATUALIZACAO 2: despesas fixas e orcamentos
-- Pode rodar mais de uma vez sem erro.

-- 1. Despesas fixas (aluguel, internet, contador, imposto...)
create table if not exists public.fixed_expenses (
  id bigint generated always as identity primary key,
  nome text not null,
  valor numeric(12,2) not null check (valor > 0),
  dia_vencimento int not null default 5 check (dia_vencimento between 1 and 31),
  ativa boolean not null default true,
  created_by_email text,
  created_at timestamptz not null default now()
);

-- 2. Orcamentos (itens ficam dentro da propria linha, em JSON)
create table if not exists public.quotes (
  id bigint generated always as identity primary key,
  cliente text not null,
  telefone text,
  endereco text,
  obra text not null,
  status text not null default 'rascunho' check (status in ('rascunho', 'enviado', 'aprovado', 'recusado')),
  validade date,
  desconto numeric(12,2) not null default 0 check (desconto >= 0),
  prazo text,
  pagamento text,
  observacoes text,
  itens jsonb not null default '[]'::jsonb,
  created_by_email text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 3. Lancamentos passam a aceitar o tipo "fixa" e ligar a uma despesa fixa
alter table public.transactions
  add column if not exists fixed_id bigint references public.fixed_expenses(id) on delete set null;

do $$
declare c record;
begin
  for c in
    select conname from pg_constraint
    where conrelid = 'public.transactions'::regclass
      and contype = 'c'
      and pg_get_constraintdef(oid) ilike '%tipo%'
  loop
    execute format('alter table public.transactions drop constraint %I', c.conname);
  end loop;

  alter table public.transactions
    add constraint transactions_tipo_check
    check (tipo in ('receita', 'contratado', 'ferramenta', 'operacional', 'fixa', 'retirada_s1', 'retirada_s2'));
end $$;

-- 4. Seguranca: so usuarios logados
alter table public.fixed_expenses enable row level security;
alter table public.quotes enable row level security;

drop policy if exists "Equipe autenticada gerencia fixas" on public.fixed_expenses;
create policy "Equipe autenticada gerencia fixas"
  on public.fixed_expenses for all to authenticated
  using (true) with check (true);

drop policy if exists "Equipe autenticada gerencia orcamentos" on public.quotes;
create policy "Equipe autenticada gerencia orcamentos"
  on public.quotes for all to authenticated
  using (true) with check (true);

-- 5. Tempo real entre os celulares
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'fixed_expenses'
  ) then
    alter publication supabase_realtime add table public.fixed_expenses;
  end if;

  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'quotes'
  ) then
    alter publication supabase_realtime add table public.quotes;
  end if;
end $$;

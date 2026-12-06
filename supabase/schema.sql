-- 1. Tabela de configurações da empresa (1 linha compartilhada pelos 2 sócios)
create table if not exists public.app_settings (
  id int primary key default 1,
  reserva_pct numeric(5,2) not null default 15,
  socio1_nome text not null default 'Sócio 1',
  socio2_nome text not null default 'Sócio 2',
  alerta_contratados_pct numeric(5,2) not null default 42,
  alerta_ferramentas_pct numeric(5,2) not null default 14,
  updated_at timestamptz not null default now(),
  constraint single_row check (id = 1)
);

insert into public.app_settings (id)
values (1)
on conflict (id) do nothing;

-- 2. Tabela de lançamentos financeiros
create table if not exists public.transactions (
  id bigint generated always as identity primary key,
  data date not null default current_date,
  tipo text not null check (tipo in ('receita', 'contratado', 'ferramenta', 'operacional', 'retirada_s1', 'retirada_s2')),
  obra text not null default 'Geral / Empresa',
  descricao text not null,
  valor numeric(12,2) not null check (valor > 0),
  created_by uuid references auth.users(id) default auth.uid(),
  created_by_email text,
  created_at timestamptz not null default now()
);

create index if not exists idx_transactions_data on public.transactions (data desc);

-- 3. Segurança (Row Level Security - Apenas usuários logados da equipe acessam)
alter table public.app_settings enable row level security;
alter table public.transactions enable row level security;

create policy "Equipe autenticada gerencia settings"
  on public.app_settings
  for all
  to authenticated
  using (true)
  with check (true);

create policy "Equipe autenticada gerencia lancamentos"
  on public.transactions
  for all
  to authenticated
  using (true)
  with check (true);

-- 4. Ativar atualização em tempo real entre os celulares dos 2 sócios
alter publication supabase_realtime add table public.transactions;
alter publication supabase_realtime add table public.app_settings;
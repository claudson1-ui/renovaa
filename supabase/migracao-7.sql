-- RENOVA - ATUALIZACAO 7: funil de clientes (prospeccao)
-- Rode DEPOIS da migracao-6.sql. Pode rodar mais de uma vez sem erro.

create table if not exists public.leads (
  id bigint generated always as identity primary key,
  nome text not null,
  tipo text not null default 'cliente' check (tipo in ('cliente', 'parceiro')),
  instagram text,
  telefone text,
  origem text,
  status text not null default 'novo' check (status in ('novo', 'contatado', 'respondeu', 'orcamento', 'fechado', 'perdido')),
  etapa int not null default 0,
  proximo_contato date,
  ultimo_contato date,
  observacoes text,
  quote_id bigint references public.quotes(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now()
);

create index if not exists idx_leads_proximo on public.leads (proximo_contato);

alter table public.leads enable row level security;

drop policy if exists "Equipe autenticada gerencia clientes em potencial" on public.leads;
create policy "Equipe autenticada gerencia clientes em potencial"
  on public.leads for all to authenticated
  using (true) with check (true);

grant select, insert, update, delete on public.leads to authenticated;
grant usage, select on all sequences in schema public to authenticated;

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'leads'
  ) then
    alter publication supabase_realtime add table public.leads;
  end if;
end $$;

notify pgrst, 'reload schema';

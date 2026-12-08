-- RENOVA - ATUALIZACAO 8: andamento da obra (etapas, diario com fotos e prazo)
-- Rode DEPOIS da migracao-7.sql. Pode rodar mais de uma vez sem erro.

-- 1. Prazo de cada obra (data de inicio, previsao atual e a previsao original)
create table if not exists public.obra_prazos (
  obra text primary key,
  inicio date,
  previsao_fim date,
  previsao_original date,
  concluida boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 2. Etapas da obra (ex.: lixar, massa corrida, 1a demao, acabamento)
create table if not exists public.obra_etapas (
  id bigint generated always as identity primary key,
  obra text not null,
  titulo text not null,
  status text not null default 'pendente' check (status in ('pendente', 'andamento', 'feita')),
  ordem int not null default 0,
  concluida_em date,
  created_by_email text,
  created_at timestamptz not null default now()
);
create index if not exists idx_obra_etapas_obra on public.obra_etapas (obra, ordem);

-- 3. Diario da obra: texto e/ou fotos (caminhos dos arquivos no Storage)
create table if not exists public.obra_registros (
  id bigint generated always as identity primary key,
  obra text not null,
  data date not null default current_date,
  texto text,
  fotos text[] not null default '{}',
  etapa_id bigint references public.obra_etapas(id) on delete set null,
  created_by_email text,
  created_at timestamptz not null default now()
);
create index if not exists idx_obra_registros_obra on public.obra_registros (obra, data desc);

-- 4. Seguranca: so usuarios logados
alter table public.obra_prazos enable row level security;
alter table public.obra_etapas enable row level security;
alter table public.obra_registros enable row level security;

drop policy if exists "Equipe gerencia prazos de obra" on public.obra_prazos;
create policy "Equipe gerencia prazos de obra" on public.obra_prazos for all to authenticated using (true) with check (true);
drop policy if exists "Equipe gerencia etapas de obra" on public.obra_etapas;
create policy "Equipe gerencia etapas de obra" on public.obra_etapas for all to authenticated using (true) with check (true);
drop policy if exists "Equipe gerencia diario de obra" on public.obra_registros;
create policy "Equipe gerencia diario de obra" on public.obra_registros for all to authenticated using (true) with check (true);

grant select, insert, update, delete on public.obra_prazos to authenticated;
grant select, insert, update, delete on public.obra_etapas to authenticated;
grant select, insert, update, delete on public.obra_registros to authenticated;
grant usage, select on all sequences in schema public to authenticated;

-- 5. Pasta privada de fotos (so quem esta logado ve)
insert into storage.buckets (id, name, public)
values ('obra-fotos', 'obra-fotos', false)
on conflict (id) do nothing;

drop policy if exists "Equipe ve fotos de obra" on storage.objects;
create policy "Equipe ve fotos de obra" on storage.objects for select to authenticated using (bucket_id = 'obra-fotos');
drop policy if exists "Equipe envia fotos de obra" on storage.objects;
create policy "Equipe envia fotos de obra" on storage.objects for insert to authenticated with check (bucket_id = 'obra-fotos');
drop policy if exists "Equipe apaga fotos de obra" on storage.objects;
create policy "Equipe apaga fotos de obra" on storage.objects for delete to authenticated using (bucket_id = 'obra-fotos');

-- 6. Tempo real
do $$
declare t text;
begin
  foreach t in array array['obra_prazos', 'obra_etapas', 'obra_registros'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

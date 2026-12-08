-- RENOVA - ATUALIZACAO 9: acesso do dono x acesso dos funcionarios
-- Rode DEPOIS da migracao-8.sql, UMA vez, ANTES de qualquer funcionario criar conta.
-- Depois de rodar, so o dono ve o financeiro. Funcionario ve apenas o que for liberado.

-- 1. Quem e dono. Hoje, todas as contas que ja existem (voce e seu socio) viram donos.
--    So preenche se a tabela estiver vazia: rodar de novo nao transforma funcionario em dono.
create table if not exists public.donos (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table public.donos enable row level security;

insert into public.donos (user_id)
select id from auth.users
where not exists (select 1 from public.donos);

-- 2. Funcionario: liga a conta de login ao cadastro de funcionario (workers) por um codigo de convite
alter table public.workers add column if not exists user_id uuid unique references auth.users(id) on delete set null;
alter table public.workers add column if not exists convite text unique;
alter table public.workers add column if not exists ver_endereco boolean not null default true;
alter table public.workers add column if not exists ver_prazo boolean not null default false;

-- 3. Escala: em que obra cada funcionario vai, em que dia (define o que ele enxerga)
create table if not exists public.escalas (
  id bigint generated always as identity primary key,
  worker_id bigint not null references public.workers(id) on delete cascade,
  obra text not null,
  data date not null,
  endereco text,
  instrucoes text,
  created_at timestamptz not null default now()
);
create index if not exists idx_escalas_worker on public.escalas (worker_id, data);

-- 4. Avisos do dono (worker_id vazio = para todos)
create table if not exists public.avisos (
  id bigint generated always as identity primary key,
  titulo text not null,
  texto text,
  worker_id bigint references public.workers(id) on delete cascade,
  ativo boolean not null default true,
  created_at timestamptz not null default now()
);

-- 5. Ponto. O horario vem do servidor (o funcionario nao digita nem edita hora)
create table if not exists public.ponto (
  id bigint generated always as identity primary key,
  worker_id bigint not null references public.workers(id) on delete cascade,
  obra text not null,
  entrada timestamptz not null default now(),
  saida timestamptz,
  aprovado boolean not null default false
);
create index if not exists idx_ponto_worker on public.ponto (worker_id, entrada desc);

-- 6. Funcoes de apoio (rodam com permissao propria e so devolvem o que cabe a cada pessoa)
create or replace function public.is_owner() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.donos where user_id = auth.uid());
$$;

create or replace function public.my_worker_id() returns bigint
language sql stable security definer set search_path = public as $$
  select id from public.workers where user_id = auth.uid() and ativo limit 1;
$$;

create or replace function public.my_obras() returns setof text
language sql stable security definer set search_path = public as $$
  select distinct obra from public.escalas where worker_id = public.my_worker_id();
$$;

create or replace function public.worker_ve_prazo() returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select ver_prazo from public.workers where id = public.my_worker_id()), false);
$$;

create or replace function public.meu_papel() returns json
language plpgsql stable security definer set search_path = public as $$
declare w public.workers;
begin
  if public.is_owner() then
    return json_build_object('papel', 'dono');
  end if;
  select * into w from public.workers where user_id = auth.uid() and ativo limit 1;
  if found then
    return json_build_object('papel', 'funcionario', 'nome', w.nome, 'worker_id', w.id, 'ver_endereco', w.ver_endereco, 'ver_prazo', w.ver_prazo);
  end if;
  return json_build_object('papel', 'nenhum');
end $$;

create or replace function public.aceitar_convite(p_codigo text) returns boolean
language plpgsql security definer set search_path = public as $$
declare wid bigint;
begin
  if auth.uid() is null or public.is_owner() then return false; end if;
  select id into wid from public.workers
    where convite = upper(trim(p_codigo)) and user_id is null and ativo;
  if wid is null then return false; end if;
  update public.workers set user_id = auth.uid(), convite = null where id = wid;
  return true;
end $$;

create or replace function public.minhas_escalas() returns table (id bigint, obra text, data date, endereco text, instrucoes text)
language sql stable security definer set search_path = public as $$
  select e.id, e.obra, e.data,
         case when w.ver_endereco then e.endereco else null end,
         e.instrucoes
  from public.escalas e join public.workers w on w.id = e.worker_id
  where e.worker_id = public.my_worker_id() and e.data >= current_date - 1
  order by e.data, e.id;
$$;

create or replace function public.meus_avisos() returns table (id bigint, titulo text, texto text, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select a.id, a.titulo, a.texto, a.created_at from public.avisos a
  where a.ativo and (a.worker_id is null or a.worker_id = public.my_worker_id())
    and public.my_worker_id() is not null
  order by a.created_at desc limit 10;
$$;

create or replace function public.meu_ponto() returns table (id bigint, obra text, entrada timestamptz, saida timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.obra, p.entrada, p.saida from public.ponto p
  where p.worker_id = public.my_worker_id() and p.entrada >= now() - interval '14 days'
  order by p.entrada desc;
$$;

create or replace function public.bater_entrada(p_obra text) returns boolean
language plpgsql security definer set search_path = public as $$
declare wid bigint := public.my_worker_id();
begin
  if wid is null then return false; end if;
  if exists (select 1 from public.ponto where worker_id = wid and saida is null) then return false; end if;
  insert into public.ponto (worker_id, obra) values (wid, coalesce(nullif(trim(p_obra), ''), 'Sem obra'));
  return true;
end $$;

create or replace function public.bater_saida() returns boolean
language plpgsql security definer set search_path = public as $$
declare wid bigint := public.my_worker_id(); n int;
begin
  if wid is null then return false; end if;
  update public.ponto set saida = now() where worker_id = wid and saida is null;
  get diagnostics n = row_count;
  return n > 0;
end $$;

revoke all on function public.is_owner(), public.my_worker_id(), public.my_obras(), public.worker_ve_prazo(),
  public.meu_papel(), public.aceitar_convite(text), public.minhas_escalas(), public.meus_avisos(),
  public.meu_ponto(), public.bater_entrada(text), public.bater_saida() from public, anon;
grant execute on function public.is_owner(), public.my_worker_id(), public.my_obras(), public.worker_ve_prazo(),
  public.meu_papel(), public.aceitar_convite(text), public.minhas_escalas(), public.meus_avisos(),
  public.meu_ponto(), public.bater_entrada(text), public.bater_saida() to authenticated;

-- 7. Regras de acesso: troca "qualquer conta logada" por "so o dono" em tudo que e financeiro
do $$
declare t text; pol record;
begin
  foreach t in array array['app_settings','transactions','fixed_expenses','quotes','payables','receivables','workers','daily_logs','leads',
                           'obra_prazos','obra_etapas','obra_registros','escalas','avisos','ponto'] loop
    for pol in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy %I on public.%I', pol.policyname, t);
    end loop;
    execute format('alter table public.%I enable row level security', t);
    execute format('create policy "Dono tem acesso total" on public.%I for all to authenticated using (public.is_owner()) with check (public.is_owner())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;
grant usage, select on all sequences in schema public to authenticated;

-- 8. O que o funcionario pode tocar, somente nas obras da escala dele
create policy "Funcionario ve etapas da escala" on public.obra_etapas
  for select to authenticated using (obra in (select public.my_obras()));
create policy "Funcionario marca etapas da escala" on public.obra_etapas
  for update to authenticated using (obra in (select public.my_obras())) with check (obra in (select public.my_obras()));

create policy "Funcionario ve diario da escala" on public.obra_registros
  for select to authenticated using (obra in (select public.my_obras()));
create policy "Funcionario registra na escala" on public.obra_registros
  for insert to authenticated with check (obra in (select public.my_obras()));

create policy "Funcionario ve prazo se liberado" on public.obra_prazos
  for select to authenticated using (obra in (select public.my_obras()) and public.worker_ve_prazo());

-- 9. Fotos: funcionario envia e ve so as fotos de registros das obras dele
drop policy if exists "Equipe ve fotos de obra" on storage.objects;
drop policy if exists "Equipe envia fotos de obra" on storage.objects;
drop policy if exists "Equipe apaga fotos de obra" on storage.objects;
drop policy if exists "Dono ve fotos" on storage.objects;
drop policy if exists "Dono envia fotos" on storage.objects;
drop policy if exists "Dono apaga fotos" on storage.objects;
drop policy if exists "Funcionario envia fotos" on storage.objects;
drop policy if exists "Funcionario ve fotos da escala" on storage.objects;

create policy "Dono ve fotos" on storage.objects for select to authenticated
  using (bucket_id = 'obra-fotos' and public.is_owner());
create policy "Dono envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'obra-fotos' and public.is_owner());
create policy "Dono apaga fotos" on storage.objects for delete to authenticated
  using (bucket_id = 'obra-fotos' and public.is_owner());
create policy "Funcionario envia fotos" on storage.objects for insert to authenticated
  with check (bucket_id = 'obra-fotos' and public.my_worker_id() is not null);
create policy "Funcionario ve fotos da escala" on storage.objects for select to authenticated
  using (
    bucket_id = 'obra-fotos'
    and exists (
      select 1 from public.obra_registros r
      where name = any (r.fotos) and r.obra in (select public.my_obras())
    )
  );

-- 10. Tempo real
do $$
declare t text;
begin
  foreach t in array array['escalas', 'avisos', 'ponto'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

notify pgrst, 'reload schema';

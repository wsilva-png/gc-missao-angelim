-- GCs da Missão Angelim · tabelas no projeto Supabase do Criativo.
-- Tudo com prefixo gc_ para não misturar com as tabelas da escala.
-- Rode no SQL Editor do Supabase. Pode rodar de novo sem problema.
--
-- Privacidade: NÃO existe coluna de endereço. lat/lng são só uma referência
-- próxima (praça, esquina, igreja do bairro) e o banco arredonda para 3 casas
-- (~100 m). O endereço da casa é combinado pelo WhatsApp do líder.

create table if not exists public.gc_campus (
  id    text primary key,              -- 'parnaiba', 'piripiri' (mesmo id do endereço /parnaiba)
  nome  text not null,
  uf    text not null default 'PI',
  ordem int  not null default 0
);

insert into public.gc_campus (id, nome, uf, ordem) values
  ('parnaiba', 'Parnaíba', 'PI', 1),
  ('piripiri', 'Piripiri', 'PI', 2)
on conflict (id) do nothing;

create table if not exists public.gc_grupos (
  id             uuid primary key default gen_random_uuid(),
  campus         text not null references public.gc_campus(id),
  nome           text not null check (length(nome) between 2 and 80),
  bairro         text not null check (length(bairro) between 2 and 80),
  dia            smallint not null check (dia between 0 and 6),   -- 0 = domingo … 6 = sábado
  horario        time not null,
  publico        text not null default 'Todos',                   -- Todos, Jovens, Casais, Mulheres, Homens…
  lider_nome     text not null check (length(lider_nome) between 2 and 80),
  lider_whatsapp text not null check (lider_whatsapp ~ '^55[1-9][0-9]9?[0-9]{8}$'),  -- só números, com 55 e DDD
  lat            numeric(7,3) not null check (lat between -34 and 6),
  lng            numeric(7,3) not null check (lng between -75 and -28),
  ativo          boolean not null default true,
  criado_em      timestamptz not null default now(),
  atualizado_em  timestamptz not null default now()
);
create index if not exists gc_grupos_campus_idx on public.gc_grupos (campus) where ativo;

-- Responsáveis: cada um cadastra e edita só os GCs do(s) seu(s) campus.
create table if not exists public.gc_responsaveis (
  user_id uuid not null references auth.users(id) on delete cascade,
  campus  text not null references public.gc_campus(id),
  primary key (user_id, campus)
);

create or replace function public.gc_responsavel_de(c text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gc_responsaveis where user_id = auth.uid() and campus = c);
$$;

create or replace function public.gc_touch() returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  new.lider_whatsapp := regexp_replace(new.lider_whatsapp, '\D', '', 'g');
  return new;
end $$;
drop trigger if exists gc_grupos_touch on public.gc_grupos;
create trigger gc_grupos_touch before insert or update on public.gc_grupos
  for each row execute function public.gc_touch();

-- Regras de acesso
alter table public.gc_campus       enable row level security;
alter table public.gc_grupos       enable row level security;
alter table public.gc_responsaveis enable row level security;

drop policy if exists gc_campus_select on public.gc_campus;
create policy gc_campus_select on public.gc_campus for select to anon, authenticated using (true);

-- Qualquer pessoa vê os GCs ativos (o site é público).
drop policy if exists gc_grupos_select on public.gc_grupos;
create policy gc_grupos_select on public.gc_grupos for select to anon, authenticated
  using (ativo or public.gc_responsavel_de(campus));

drop policy if exists gc_grupos_insert on public.gc_grupos;
create policy gc_grupos_insert on public.gc_grupos for insert to authenticated
  with check (public.gc_responsavel_de(campus));

drop policy if exists gc_grupos_update on public.gc_grupos;
create policy gc_grupos_update on public.gc_grupos for update to authenticated
  using (public.gc_responsavel_de(campus)) with check (public.gc_responsavel_de(campus));

drop policy if exists gc_grupos_delete on public.gc_grupos;
create policy gc_grupos_delete on public.gc_grupos for delete to authenticated
  using (public.gc_responsavel_de(campus));

-- Cada responsável vê só o próprio vínculo; quem cadastra responsáveis é o admin pelo painel.
drop policy if exists gc_resp_select on public.gc_responsaveis;
create policy gc_resp_select on public.gc_responsaveis for select to authenticated
  using (user_id = auth.uid());

-- O público só lê estas colunas (nada de datas internas).
revoke all on public.gc_grupos from anon;
grant select (id, campus, nome, bairro, dia, horario, publico, lider_nome, lider_whatsapp, lat, lng, ativo) on public.gc_grupos to anon;
grant select on public.gc_campus to anon;

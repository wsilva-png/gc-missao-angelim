-- Painel dos GCs (gc.missaoangelim.app/painel) · projeto Supabase "Angelim Escala".
-- Tudo com prefixo gc_ para não misturar com as tabelas da escala.
-- Pode rodar de novo sem problema.
--
-- Quem entra: quem está em gc_equipe (pelo e-mail). Papel 'admin' mexe em tudo;
-- 'supervisor' cria e edita só os GCs da própria supervisão.
-- O site público lê só nome, supervisão, dia, horário, bairro e líder (função gc_publico).

create table if not exists public.gc_grupos (
  id            uuid primary key default gen_random_uuid(),
  nome          text not null check (length(trim(nome)) between 2 and 60),
  supervisao    text not null check (supervisao in ('BLUE','GREEN','RED','YELLOW')),
  dia           smallint check (dia between 0 and 6),              -- 0 = domingo … 6 = sábado
  horario       time,
  bairro        text,
  local         text,                                              -- o que vai no banner ("Local: ...")
  lider         text,
  telefone      text,                                              -- como aparece no banner: (86) 9 9999-9999
  extra         text,                                              -- ex.: "Crianças de 7 a 10 anos"
  pasta_drive   text,                                              -- id da pasta do GC no Drive
  ativo         boolean not null default true,
  criado_em     timestamptz not null default now(),
  atualizado_em timestamptz not null default now(),
  atualizado_por text
);
create unique index if not exists gc_grupos_nome_uk on public.gc_grupos (lower(nome));

create table if not exists public.gc_equipe (
  email      text primary key check (email = lower(email)),
  nome       text,
  papel      text not null check (papel in ('admin','supervisor')),
  supervisao text check (supervisao in ('BLUE','GREEN','RED','YELLOW')),
  criado_em  timestamptz not null default now()
);

-- quem sou eu no painel (pelo e-mail do login)
create or replace function public.gc_eu() returns public.gc_equipe
  language sql stable security definer set search_path = public as $$
  select * from public.gc_equipe where email = lower(coalesce(auth.jwt() ->> 'email', ''));
$$;
create or replace function public.gc_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gc_equipe where email = lower(coalesce(auth.jwt() ->> 'email', '')) and papel = 'admin');
$$;
create or replace function public.gc_pode(sup text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gc_equipe e where e.email = lower(coalesce(auth.jwt() ->> 'email', ''))
                 and (e.papel = 'admin' or e.supervisao = sup));
$$;
-- antes do login: este e-mail pode entrar no painel?
create or replace function public.gc_pode_entrar(p_email text) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.gc_equipe where email = lower(trim(p_email)));
$$;
-- o site público: só o que aparece na busca (sem endereço e sem telefone)
create or replace function public.gc_publico()
  returns table (nome text, supervisao text, dia smallint, horario text, bairro text, lider text, pasta_drive text)
  language sql stable security definer set search_path = public as $$
  select nome, supervisao, dia, to_char(horario, 'HH24:MI'), bairro, lider, pasta_drive
  from public.gc_grupos where ativo order by nome;
$$;

create or replace function public.gc_touch() returns trigger language plpgsql as $$
begin
  new.atualizado_em := now();
  new.atualizado_por := coalesce(auth.jwt() ->> 'email', new.atualizado_por);
  new.nome := trim(new.nome);
  return new;
end $$;
drop trigger if exists gc_grupos_touch on public.gc_grupos;
create trigger gc_grupos_touch before insert or update on public.gc_grupos
  for each row execute function public.gc_touch();

alter table public.gc_grupos enable row level security;
alter table public.gc_equipe enable row level security;

-- (gc_eu() devolve uma linha; "linha is not null" só é verdade se TODOS os campos estiverem preenchidos,
--  e o admin não tem supervisão — por isso a checagem usa gc_membro(), que devolve true/false)
create or replace function public.gc_membro() returns boolean language sql stable security definer set search_path to 'public' as $$
  select exists (select 1 from public.gc_equipe e where e.email = lower(coalesce(auth.jwt() ->> 'email', '')));
$$;
revoke all on function public.gc_membro() from public, anon;
grant execute on function public.gc_membro() to authenticated;
drop policy if exists gc_grupos_ver on public.gc_grupos;
create policy gc_grupos_ver on public.gc_grupos for select to authenticated using ((select public.gc_membro()));
drop policy if exists gc_grupos_criar on public.gc_grupos;
create policy gc_grupos_criar on public.gc_grupos for insert to authenticated with check (public.gc_pode(supervisao));
drop policy if exists gc_grupos_editar on public.gc_grupos;
create policy gc_grupos_editar on public.gc_grupos for update to authenticated
  using (public.gc_pode(supervisao)) with check (public.gc_pode(supervisao));
drop policy if exists gc_grupos_apagar on public.gc_grupos;
create policy gc_grupos_apagar on public.gc_grupos for delete to authenticated using (public.gc_admin());

drop policy if exists gc_equipe_ver on public.gc_equipe;
create policy gc_equipe_ver on public.gc_equipe for select to authenticated
  using (email = lower(coalesce(auth.jwt() ->> 'email', '')) or public.gc_admin());
drop policy if exists gc_equipe_admin on public.gc_equipe;
create policy gc_equipe_admin on public.gc_equipe for all to authenticated
  using (public.gc_admin()) with check (public.gc_admin());

revoke all on public.gc_grupos, public.gc_equipe from anon;
grant select, insert, update, delete on public.gc_grupos, public.gc_equipe to authenticated;
revoke execute on function public.gc_eu(), public.gc_admin(), public.gc_pode(text) from anon;
grant execute on function public.gc_pode_entrar(text), public.gc_publico() to anon, authenticated;

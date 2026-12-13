-- Banco do Xadrez com o Clawd (Supabase). Rode no SQL Editor de um projeto novo.
-- Login: Authentication → Email ligado, "Confirm email" desligado (o app usa
-- nome_de_usuario@xadrez-clawd.invalid como e-mail, então não há e-mail de verdade).

-- 1) Progresso sincronizado: um save (JSON) por conta, com revisão para não perder lances
create table public.saves (
  user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data jsonb not null,
  rev bigint not null default 1,
  updated_at timestamptz not null default now(),
  constraint saves_size check (pg_column_size(data) < 3000000)
);
alter table public.saves enable row level security;
create policy "le o proprio save" on public.saves for select to authenticated using ((select auth.uid()) = user_id);
create policy "cria o proprio save" on public.saves for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "atualiza o proprio save" on public.saves for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
revoke all on public.saves from anon;

create function public.saves_touch() returns trigger language plpgsql set search_path = '' as $$
begin new.updated_at := now(); return new; end; $$;
create trigger saves_touch before update on public.saves for each row execute function public.saves_touch();

-- 2) Limite de perguntas ao tutor com IA (por conta e por dia, e um teto geral do dia)
create table public.ai_usage (
  user_id uuid not null references auth.users(id) on delete cascade,
  day date not null default ((now() at time zone 'America/Sao_Paulo')::date),
  n int not null default 0,
  primary key (user_id, day)
);
alter table public.ai_usage enable row level security;
create policy "ve o proprio uso" on public.ai_usage for select to authenticated using ((select auth.uid()) = user_id);
revoke all on public.ai_usage from anon;

-- devolve quantas perguntas a conta já fez hoje (contando esta), -1 = limite da conta, -2 = teto do dia
create function public.ai_take(uid uuid, per_user int, per_day int) returns int
language plpgsql security definer set search_path = '' as $$
declare d date := (now() at time zone 'America/Sao_Paulo')::date; total int; mine int;
begin
  perform pg_advisory_xact_lock(hashtext('ai_take'));
  select coalesce(sum(n), 0) into total from public.ai_usage where day = d;
  if total >= per_day then return -2; end if;
  insert into public.ai_usage(user_id, day, n) values (uid, d, 1)
    on conflict (user_id, day) do update set n = public.ai_usage.n + 1
    returning n into mine;
  if mine > per_user then
    update public.ai_usage set n = n - 1 where user_id = uid and day = d;
    return -1;
  end if;
  return mine;
end; $$;
revoke execute on function public.ai_take(uuid, int, int) from public, anon, authenticated;
grant execute on function public.ai_take(uuid, int, int) to service_role;

-- 3) Recuperação de senha por código (não há e-mail de verdade): o jogo mostra um código ao criar a conta;
-- aqui fica só o hash (bcrypt). A função "recover" confere o código e troca a senha.
create extension if not exists pgcrypto with schema extensions;

create table if not exists public.recovery (
  user_id uuid primary key references auth.users(id) on delete cascade,
  code_hash text not null,
  created_at timestamptz not null default now()
);
alter table public.recovery enable row level security;
revoke all on public.recovery from anon, authenticated;

-- tentativas (para frear quem tenta adivinhar códigos)
create table if not exists public.recovery_tries (
  id bigserial primary key,
  uname text not null,
  at timestamptz not null default now()
);
alter table public.recovery_tries enable row level security;
revoke all on public.recovery_tries from anon, authenticated;

-- a própria conta grava (ou troca) o seu código
create or replace function public.set_recovery(code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if code !~ '^[0-9A-Z]{12}$' then raise exception 'código inválido'; end if;
  insert into public.recovery(user_id, code_hash) values (auth.uid(), extensions.crypt(code, extensions.gen_salt('bf', 8)))
    on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
end; $$;
revoke execute on function public.set_recovery(text) from public, anon;
grant execute on function public.set_recovery(text) to authenticated;

-- quando a conta gravou o código (null = ainda não tem)
create or replace function public.has_recovery() returns timestamptz
language sql security definer set search_path = '' stable as $$
  select created_at from public.recovery where user_id = auth.uid();
$$;
revoke execute on function public.has_recovery() from public, anon;
grant execute on function public.has_recovery() to authenticated;

-- só para a função "recover" (service_role): conta tentativas, confere o código, grava um código novo
create or replace function public.recovery_try(uname text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  delete from public.recovery_tries where at < now() - interval '1 day';
  insert into public.recovery_tries(uname) values (uname);
  select count(*) into n from public.recovery_tries where recovery_tries.uname = recovery_try.uname and at > now() - interval '1 hour';
  return n;
end; $$;

create or replace function public.recover_check(uname text, code text) returns uuid
language sql security definer set search_path = '' stable as $$
  select r.user_id from public.recovery r join auth.users u on u.id = r.user_id
  where u.email = lower(uname) || '@xadrez-clawd.invalid' and r.code_hash = extensions.crypt(code, r.code_hash);
$$;

create or replace function public.recovery_for(uid uuid, code text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.recovery(user_id, code_hash) values (uid, extensions.crypt(code, extensions.gen_salt('bf', 8)))
    on conflict (user_id) do update set code_hash = excluded.code_hash, created_at = now();
end; $$;

revoke execute on function public.recovery_try(text) from public, anon, authenticated;
revoke execute on function public.recover_check(text, text) from public, anon, authenticated;
revoke execute on function public.recovery_for(uuid, text) from public, anon, authenticated;
grant execute on function public.recovery_try(text) to service_role;
grant execute on function public.recover_check(text, text) to service_role;
grant execute on function public.recovery_for(uuid, text) to service_role;

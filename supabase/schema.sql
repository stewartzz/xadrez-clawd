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

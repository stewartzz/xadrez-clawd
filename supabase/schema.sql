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
-- 4) Perfis públicos, Elo online e ranking
-- O perfil é montado sozinho a partir do save (gatilho em saves). O Elo online só muda aqui no servidor:
-- os dois aparelhos avisam o começo da partida (report_start) e o resultado (report_online).
-- Resultado vale quando os dois concordam; se só um avisou, vale na hora se ele admite a derrota,
-- ou depois de 10 minutos sem o outro contestar (quem fecha o app para fugir da derrota perde igual).
create table if not exists public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique,
  name text not null default '',
  look jsonb not null default '{}'::jsonb,
  bot_rating int, bot_w int not null default 0, bot_d int not null default 0, bot_l int not null default 0,
  puzzle_rating int,
  online_rating int not null default 1200, online_peak int not null default 1200,
  online_w int not null default 0, online_d int not null default 0, online_l int not null default 0,
  hidden boolean not null default false,
  bio text not null default '' check (char_length(bio) <= 160),
  joined_at timestamptz not null default now(),
  seen_at timestamptz not null default now()
);
alter table public.profiles enable row level security;
revoke all on public.profiles from anon, authenticated;

create or replace function public.profile_from_save() returns trigger
language plpgsql security definer set search_path = '' as $$
declare u text; d jsonb := new.data; bw int; bd int; bl int; col text;
begin
  select split_part(email, '@', 1) into u from auth.users where id = new.user_id;
  if u is null then return new; end if;
  select coalesce(sum((v->>'w')::int), 0), coalesce(sum((v->>'d')::int), 0), coalesce(sum((v->>'l')::int), 0) into bw, bd, bl
    from jsonb_each(case when jsonb_typeof(d->'botStats') = 'object' then d->'botStats' else '{}'::jsonb end) as e(k, v)
    where k <> 'online' and jsonb_typeof(v) = 'object';
  col := coalesce(d->'online'->>'color', '');
  if col !~ '^#[0-9a-fA-F]{6}$' then col := '#D97757'; end if;
  insert into public.profiles(user_id, username, name, look, bot_rating, bot_w, bot_d, bot_l, puzzle_rating, seen_at)
  values (new.user_id, u, left(coalesce(d->>'name', ''), 24),
          jsonb_build_object('color', col, 'acc', left(coalesce(d->'online'->>'acc', 'none'), 24)),
          round((d->>'rating')::numeric)::int, bw, bd, bl, round((d->>'puzzleRating')::numeric)::int, now())
  on conflict (user_id) do update set username = excluded.username, name = excluded.name, look = excluded.look,
    bot_rating = excluded.bot_rating, bot_w = excluded.bot_w, bot_d = excluded.bot_d, bot_l = excluded.bot_l,
    puzzle_rating = excluded.puzzle_rating, seen_at = now();
  return new;
exception when others then return new; -- o perfil nunca impede o save
end; $$;
revoke execute on function public.profile_from_save() from public, anon, authenticated;
drop trigger if exists saves_profile on public.saves;
create trigger saves_profile after insert or update on public.saves for each row execute function public.profile_from_save();

-- perfil mínimo para quem ainda não tem save
create or replace function public.profile_ensure(uid uuid) returns void
language sql security definer set search_path = '' as $$
  insert into public.profiles(user_id, username)
  select id, split_part(email, '@', 1) from auth.users where id = uid
  on conflict (user_id) do nothing;
$$;
revoke execute on function public.profile_ensure(uuid) from public, anon, authenticated;

create table if not exists public.online_starts (
  game_key text not null, user_id uuid not null references auth.users(id) on delete cascade,
  color text not null check (color in ('w', 'b')), opp text not null,
  at timestamptz not null default now(), primary key (game_key, user_id)
);
create table if not exists public.online_claims (
  game_key text not null, user_id uuid not null references auth.users(id) on delete cascade,
  result text not null check (result in ('1-0', '0-1', '1/2-1/2')), reason text not null default '',
  moves text[] not null default '{}', tc jsonb,
  at timestamptz not null default now(), primary key (game_key, user_id)
);
create table if not exists public.online_games (
  game_key text primary key,
  white uuid references auth.users(id) on delete set null, black uuid references auth.users(id) on delete set null,
  result text not null, reason text not null default '', moves text[] not null default '{}', tc jsonb,
  w_before int, w_after int, b_before int, b_after int,
  status text not null check (status in ('rated', 'disputed')),
  at timestamptz not null default now()
);
create index if not exists online_games_white on public.online_games(white, at desc);
create index if not exists online_games_black on public.online_games(black, at desc);
alter table public.online_starts enable row level security;
alter table public.online_claims enable row level security;
alter table public.online_games enable row level security;
revoke all on public.online_starts, public.online_claims, public.online_games from anon, authenticated;

create or replace function public.online_settle(key text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  sw public.online_starts; sb public.online_starts; cw public.online_claims; cb public.online_claims; c public.online_claims;
  uw text; ub text; res text; rw int; rb int; s numeric; e numeric; nw int; nb int; k int := 32; mv text[]; t jsonb; why text;
begin
  perform pg_advisory_xact_lock(hashtext('online:' || key));
  if exists (select 1 from public.online_games where game_key = key) then return; end if;
  select * into sw from public.online_starts where game_key = key and color = 'w' order by at limit 1;
  if not found then return; end if;
  select * into sb from public.online_starts where game_key = key and color = 'b' order by at limit 1;
  if not found or sw.user_id = sb.user_id then return; end if;
  select split_part(email, '@', 1) into uw from auth.users where id = sw.user_id;
  select split_part(email, '@', 1) into ub from auth.users where id = sb.user_id;
  if uw is distinct from sb.opp or ub is distinct from sw.opp then return; end if; -- os dois precisam ter jogado um contra o outro
  select * into cw from public.online_claims where game_key = key and user_id = sw.user_id;
  select * into cb from public.online_claims where game_key = key and user_id = sb.user_id;
  if cw.game_key is null and cb.game_key is null then return; end if;
  if cw.game_key is not null and cb.game_key is not null then
    if cw.result <> cb.result then
      insert into public.online_games(game_key, white, black, result, reason, status) values (key, sw.user_id, sb.user_id, cw.result, 'resultados diferentes', 'disputed');
      return;
    end if;
    if coalesce(array_length(cw.moves, 1), 0) >= coalesce(array_length(cb.moves, 1), 0) then c := cw; else c := cb; end if;
  else
    if cw.game_key is not null then c := cw; else c := cb; end if;
    -- só um avisou: vale já se ele admite a derrota; senão espera 10 minutos o outro contestar
    if not ((c.user_id = sw.user_id and c.result = '0-1') or (c.user_id = sb.user_id and c.result = '1-0'))
       and c.at > now() - interval '10 minutes' then return; end if;
  end if;
  res := c.result; mv := c.moves; t := c.tc; why := c.reason;
  perform public.profile_ensure(sw.user_id); perform public.profile_ensure(sb.user_id);
  select online_rating into rw from public.profiles where user_id = sw.user_id for update;
  select online_rating into rb from public.profiles where user_id = sb.user_id for update;
  s := case res when '1-0' then 1 when '0-1' then 0 else 0.5 end;
  e := 1 / (1 + power(10::numeric, (rb - rw) / 400.0));
  nw := round(rw + k * (s - e)); nb := round(rb + k * ((1 - s) - (1 - e)));
  update public.profiles set online_rating = nw, online_peak = greatest(online_peak, nw),
    online_w = online_w + (s = 1)::int, online_d = online_d + (s = 0.5)::int, online_l = online_l + (s = 0)::int where user_id = sw.user_id;
  update public.profiles set online_rating = nb, online_peak = greatest(online_peak, nb),
    online_w = online_w + (s = 0)::int, online_d = online_d + (s = 0.5)::int, online_l = online_l + (s = 1)::int where user_id = sb.user_id;
  insert into public.online_games(game_key, white, black, result, reason, moves, tc, w_before, w_after, b_before, b_after, status)
  values (key, sw.user_id, sb.user_id, res, why, mv, t, rw, nw, rb, nb, 'rated');
end; $$;
revoke execute on function public.online_settle(text) from public, anon, authenticated;

create or replace function public.online_settle_all() returns void
language plpgsql security definer set search_path = '' as $$
declare r record;
begin
  for r in select distinct c.game_key from public.online_claims c
           where not exists (select 1 from public.online_games g where g.game_key = c.game_key) and c.at < now() - interval '10 minutes'
           limit 50 loop
    perform public.online_settle(r.game_key);
  end loop;
  delete from public.online_starts s where s.at < now() - interval '3 days';
  delete from public.online_claims c where c.at < now() - interval '3 days';
end; $$;
revoke execute on function public.online_settle_all() from public, anon, authenticated;

create or replace function public.report_start(game_key text, color text, opp text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  if game_key !~ '^[A-Za-z0-9-]{6,60}$' or color not in ('w', 'b') or opp !~ '^[a-z0-9._]{3,20}$' then raise exception 'dados inválidos'; end if;
  insert into public.online_starts(game_key, user_id, color, opp) values (game_key, auth.uid(), color, opp) on conflict do nothing;
end; $$;
revoke execute on function public.report_start(text, text, text) from public, anon;
grant execute on function public.report_start(text, text, text) to authenticated;

create or replace function public.report_online(game_key text, color text, opp text, result text, reason text, moves text[], tc jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare g public.online_games; me uuid := auth.uid();
begin
  if me is null then raise exception 'sem login'; end if;
  if result not in ('1-0', '0-1', '1/2-1/2') or coalesce(array_length(moves, 1), 0) > 1000
     or exists (select 1 from unnest(moves) m where m !~ '^[a-h][1-8][a-h][1-8][qrbn]?$') then raise exception 'dados inválidos'; end if;
  perform public.report_start(game_key, color, opp);
  insert into public.online_claims(game_key, user_id, result, reason, moves, tc)
  values (game_key, me, result, left(coalesce(reason, ''), 40), moves, tc) on conflict do nothing;
  perform public.online_settle(report_online.game_key);
  select * into g from public.online_games where online_games.game_key = report_online.game_key;
  if not found then return jsonb_build_object('status', 'pending'); end if;
  return jsonb_build_object('status', g.status,
    'before', case when g.white = me then g.w_before else g.b_before end,
    'after', case when g.white = me then g.w_after else g.b_after end);
end; $$;
revoke execute on function public.report_online(text, text, text, text, text, text[], jsonb) from public, anon;
grant execute on function public.report_online(text, text, text, text, text, text[], jsonb) to authenticated;

-- partidas que o jogador escolheu mostrar no perfil
create table if not exists public.published_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  local_id text not null check (char_length(local_id) <= 60),
  title text not null default '' check (char_length(title) <= 80),
  game jsonb not null check (pg_column_size(game) < 30000),
  created_at timestamptz not null default now(),
  unique (user_id, local_id)
);
alter table public.published_games enable row level security;
revoke all on public.published_games from anon, authenticated;
grant select on public.published_games to anon, authenticated;
grant insert, update, delete on public.published_games to authenticated;
drop policy if exists "partidas publicadas sao publicas" on public.published_games;
create policy "partidas publicadas sao publicas" on public.published_games for select to anon, authenticated using (true);
drop policy if exists "publica as proprias" on public.published_games;
create policy "publica as proprias" on public.published_games for insert to authenticated with check ((select auth.uid()) = user_id);
drop policy if exists "edita as proprias" on public.published_games;
create policy "edita as proprias" on public.published_games for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
drop policy if exists "apaga as proprias" on public.published_games;
create policy "apaga as proprias" on public.published_games for delete to authenticated using ((select auth.uid()) = user_id);

create or replace function public.published_limit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select count(*) from public.published_games where user_id = new.user_id) >= 50 then
    raise exception 'limite de 50 partidas publicadas';
  end if;
  return new;
end; $$;
revoke execute on function public.published_limit() from public, anon, authenticated;
drop trigger if exists published_limit on public.published_games;
create trigger published_limit before insert on public.published_games for each row execute function public.published_limit();

create or replace function public.ranking(kind text default 'online', lim int default 100)
returns table(username text, name text, look jsonb, rating int, w int, d int, l int)
language plpgsql security definer set search_path = '' as $$
begin
  perform public.online_settle_all();
  return query
    select p.username, p.name, p.look,
      case kind when 'online' then p.online_rating when 'bot' then p.bot_rating else p.puzzle_rating end,
      case kind when 'online' then p.online_w when 'bot' then p.bot_w else 0 end,
      case kind when 'online' then p.online_d when 'bot' then p.bot_d else 0 end,
      case kind when 'online' then p.online_l when 'bot' then p.bot_l else 0 end
    from public.profiles p
    where not p.hidden and case kind
      when 'online' then p.online_w + p.online_d + p.online_l > 0
      when 'bot' then p.bot_w + p.bot_d + p.bot_l > 0 and p.bot_rating is not null
      else p.puzzle_rating is not null end
    order by 4 desc nulls last, p.username
    limit least(greatest(lim, 1), 200);
end; $$;
revoke execute on function public.ranking(text, int) from public;
grant execute on function public.ranking(text, int) to anon, authenticated;

create or replace function public.player_profile(uname text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; me uuid := auth.uid(); ng int;
begin
  perform public.online_settle_all();
  if me is not null then perform public.profile_ensure(me); end if;
  select * into p from public.profiles where username = lower(uname);
  if not found or (p.hidden and p.user_id is distinct from me) then return null; end if;
  ng := p.online_w + p.online_d + p.online_l;
  return jsonb_build_object(
    'username', p.username, 'name', p.name, 'look', p.look, 'bio', p.bio, 'joined', p.joined_at, 'seen', p.seen_at,
    'me', p.user_id = me, 'hidden', p.hidden,
    'bot', jsonb_build_object('rating', p.bot_rating, 'w', p.bot_w, 'd', p.bot_d, 'l', p.bot_l),
    'puzzle', p.puzzle_rating,
    'online', jsonb_build_object('rating', p.online_rating, 'peak', p.online_peak, 'w', p.online_w, 'd', p.online_d, 'l', p.online_l,
      'rank', case when ng > 0 then (select count(*) + 1 from public.profiles q where not q.hidden and q.online_w + q.online_d + q.online_l > 0 and q.online_rating > p.online_rating) end),
    'recent', coalesce((select jsonb_agg(x order by x->>'at' desc) from (
        select jsonb_build_object('at', g.at, 'color', case when g.white = p.user_id then 'w' else 'b' end,
          'opp', (select q.username from public.profiles q where q.user_id = case when g.white = p.user_id then g.black else g.white end),
          'result', g.result, 'reason', g.reason, 'status', g.status, 'plies', coalesce(array_length(g.moves, 1), 0),
          'before', case when g.white = p.user_id then g.w_before else g.b_before end,
          'after', case when g.white = p.user_id then g.w_after else g.b_after end) x
        from public.online_games g where g.white = p.user_id or g.black = p.user_id order by g.at desc limit 15) t), '[]'::jsonb),
    'published', coalesce((select jsonb_agg(jsonb_build_object('id', g.id, 'title', g.title, 'at', g.created_at, 'game', g.game - 'moves' || jsonb_build_object('plies', jsonb_array_length(coalesce(g.game->'moves', '[]'::jsonb)))) order by g.created_at desc)
        from public.published_games g where g.user_id = p.user_id), '[]'::jsonb)
  );
end; $$;
revoke execute on function public.player_profile(text) from public;
grant execute on function public.player_profile(text) to anon, authenticated;

create or replace function public.profile_set(p_hidden boolean, p_bio text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'sem login'; end if;
  perform public.profile_ensure(auth.uid());
  update public.profiles set hidden = coalesce(p_hidden, hidden), bio = left(coalesce(p_bio, bio), 160) where user_id = auth.uid();
end; $$;
revoke execute on function public.profile_set(boolean, text) from public, anon;
grant execute on function public.profile_set(boolean, text) to authenticated;

-- perfis para quem já tinha save (rodar uma vez)
update public.saves set data = data;

-- uma partida publicada, com o @ de quem publicou
create or replace function public.published_game(pid uuid) returns jsonb
language sql security definer set search_path = '' stable as $$
  select jsonb_build_object('id', g.id, 'title', g.title, 'created_at', g.created_at, 'game', g.game,
    'owner', (select p.username from public.profiles p where p.user_id = g.user_id),
    'owner_name', (select p.name from public.profiles p where p.user_id = g.user_id))
  from public.published_games g where g.id = pid;
$$;
revoke execute on function public.published_game(uuid) from public;
grant execute on function public.published_game(uuid) to anon, authenticated;

-- ============================================================ mensagens (chat fora da partida)
-- Tudo passa por funções: as tabelas não são lidas direto pelo app.
alter table public.profiles add column if not exists inbox text unique;
alter table public.profiles add column if not exists dm_open boolean not null default true;

create table if not exists public.dm_messages (
  id bigint generated always as identity primary key,
  sender uuid not null references auth.users(id) on delete cascade,
  recipient uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('text', 'invite')),
  body text not null default '' check (char_length(body) <= 300),
  invite jsonb,
  state text check (state in ('pending', 'accepted', 'declined', 'canceled')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists dm_messages_recipient on public.dm_messages(recipient, created_at desc);
create index if not exists dm_messages_sender on public.dm_messages(sender, created_at desc);
alter table public.dm_messages enable row level security;
revoke all on public.dm_messages from anon, authenticated;

create table if not exists public.dm_blocks (
  user_id uuid not null references auth.users(id) on delete cascade,
  blocked uuid not null references auth.users(id) on delete cascade,
  primary key (user_id, blocked)
);
alter table public.dm_blocks enable row level security;
revoke all on public.dm_blocks from anon, authenticated;

create table if not exists public.dm_devices (
  key_hash text primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  last_check timestamptz not null default now()
);
alter table public.dm_devices enable row level security;
revoke all on public.dm_devices from anon, authenticated;

-- caixa (tópico do "toque" MQTT): id aleatório, criado na primeira vez
create or replace function public.dm_ensure_inbox(uid uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare v text;
begin
  perform public.profile_ensure(uid);
  select inbox into v from public.profiles where user_id = uid;
  if v is null then
    v := substr(md5(gen_random_uuid()::text || clock_timestamp()::text), 1, 16);
    update public.profiles set inbox = v where user_id = uid;
  end if;
  return v;
end; $$;
revoke execute on function public.dm_ensure_inbox(uuid) from public, anon, authenticated;

-- uma mensagem vista por quem pede (mine, estado do convite com "expired")
create or replace function public.dm_msg_json(m public.dm_messages) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'id', m.id, 'mine', m.sender = auth.uid(), 'kind', m.kind, 'body', m.body, 'invite', m.invite,
    'state', case when m.kind = 'invite' and m.state = 'pending' and m.created_at < now() - interval '10 minutes' then 'expired' else m.state end,
    'at', m.created_at, 'read', m.read_at is not null);
$$;
revoke execute on function public.dm_msg_json(public.dm_messages) from public, anon, authenticated;

create or replace function public.dm_peer_id(p_peer text) returns uuid
language sql stable security definer set search_path = '' as $$
  select user_id from public.profiles where username = lower(trim(p_peer));
$$;
revoke execute on function public.dm_peer_id(text) from public, anon, authenticated;

create or replace function public.dm_me() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); ib text;
begin
  if me is null then raise exception 'Entre na sua conta para usar as mensagens.'; end if;
  ib := public.dm_ensure_inbox(me);
  return jsonb_build_object('inbox', ib, 'open', (select dm_open from public.profiles where user_id = me));
end; $$;

create or replace function public.dm_threads() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid();
begin
  if me is null then return '[]'::jsonb; end if;
  return coalesce((
    with m as (
      select case when x.sender = me then x.recipient else x.sender end as peer, x.id, x.recipient, x.read_at
      from public.dm_messages x where x.sender = me or x.recipient = me
    ),
    last as (select distinct on (peer) peer, id from m order by peer, id desc),
    unread as (select peer, count(*) as n from m where recipient = me and read_at is null group by peer)
    select jsonb_agg(jsonb_build_object(
      'username', p.username, 'name', p.name, 'look', p.look, 'inbox', p.inbox,
      'last', public.dm_msg_json(d), 'unread', coalesce(u.n, 0),
      'blocked', exists(select 1 from public.dm_blocks b where b.user_id = me and b.blocked = l.peer)
    ) order by l.id desc)
    from last l
    join public.dm_messages d on d.id = l.id
    join public.profiles p on p.user_id = l.peer
    left join unread u on u.peer = l.peer
  ), '[]'::jsonb);
end; $$;

create or replace function public.dm_history(p_peer text, p_before bigint default null, p_lim int default 50) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare me uuid := auth.uid(); pid uuid := public.dm_peer_id(p_peer); pr public.profiles;
begin
  if me is null then raise exception 'Entre na sua conta para usar as mensagens.'; end if;
  if pid is null then raise exception 'Não achei ninguém com esse @usuário.'; end if;
  select * into pr from public.profiles where user_id = pid;
  return jsonb_build_object(
    'peer', jsonb_build_object('username', pr.username, 'name', pr.name, 'look', pr.look, 'inbox', pr.inbox,
      'blocked', exists(select 1 from public.dm_blocks b where b.user_id = me and b.blocked = pid)),
    'msgs', coalesce((
      select jsonb_agg(public.dm_msg_json(x) order by x.id desc) from (
        select * from public.dm_messages y
        where ((y.sender = me and y.recipient = pid) or (y.sender = pid and y.recipient = me))
          and (p_before is null or y.id < p_before)
        order by y.id desc limit least(greatest(p_lim, 1), 100)) x), '[]'::jsonb));
end; $$;

create or replace function public.dm_send(p_peer text, p_kind text, p_body text default '', p_invite jsonb default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); pid uuid := public.dm_peer_id(p_peer); n int; r public.dm_messages; b text := trim(coalesce(p_body, ''));
begin
  if me is null then raise exception 'Entre na sua conta para mandar mensagens.'; end if;
  if pid is null then raise exception 'Não achei ninguém com esse @usuário.'; end if;
  if pid = me then raise exception 'Você não pode mandar mensagem para você mesmo.'; end if;
  if exists(select 1 from public.dm_blocks where (user_id = pid and blocked = me) or (user_id = me and blocked = pid)) then
    raise exception 'Não dá para mandar mensagem para essa pessoa.';
  end if;
  if not coalesce((select dm_open from public.profiles where user_id = pid), true)
     and not exists(select 1 from public.dm_messages where sender = pid and recipient = me) then
    raise exception 'Essa pessoa não aceita mensagens novas.';
  end if;
  select count(*) into n from public.dm_messages where sender = me and created_at > now() - interval '1 minute';
  if n >= 20 then raise exception 'Calma! Muitas mensagens em pouco tempo. Espere um pouquinho.'; end if;
  if p_kind = 'text' then
    if b = '' then raise exception 'Mensagem vazia.'; end if;
    if char_length(b) > 300 then raise exception 'Mensagem longa demais (máximo 300 letras).'; end if;
    insert into public.dm_messages(sender, recipient, kind, body) values (me, pid, 'text', b) returning * into r;
  elsif p_kind = 'invite' then
    if coalesce(p_invite->>'code', '') !~ '^[A-Z2-9]{6}$' then raise exception 'Convite inválido.'; end if;
    update public.dm_messages set state = 'canceled' where sender = me and recipient = pid and kind = 'invite' and state = 'pending';
    insert into public.dm_messages(sender, recipient, kind, invite, state)
      values (me, pid, 'invite', jsonb_build_object('code', p_invite->>'code', 'tc', p_invite->'tc'), 'pending') returning * into r;
  else
    raise exception 'Tipo de mensagem inválido.';
  end if;
  return jsonb_build_object('msg', public.dm_msg_json(r), 'inbox', public.dm_ensure_inbox(pid));
end; $$;

create or replace function public.dm_read(p_peer text) returns void
language sql security definer set search_path = '' as $$
  update public.dm_messages set read_at = now()
  where recipient = auth.uid() and sender = public.dm_peer_id(p_peer) and read_at is null;
$$;

create or replace function public.dm_answer(p_id bigint, p_accept boolean) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.dm_messages;
begin
  update public.dm_messages set state = case when p_accept then 'accepted' else 'declined' end, read_at = coalesce(read_at, now())
  where id = p_id and recipient = auth.uid() and kind = 'invite' and state = 'pending' and created_at > now() - interval '10 minutes'
  returning * into r;
  if r.id is null then raise exception 'Esse convite não vale mais.'; end if;
  return jsonb_build_object('msg', public.dm_msg_json(r), 'inbox', public.dm_ensure_inbox(r.sender));
end; $$;

create or replace function public.dm_cancel(p_id bigint) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r public.dm_messages;
begin
  update public.dm_messages set state = 'canceled'
  where id = p_id and sender = auth.uid() and kind = 'invite' and state = 'pending' returning * into r;
  if r.id is null then return null; end if;
  return jsonb_build_object('msg', public.dm_msg_json(r), 'inbox', public.dm_ensure_inbox(r.recipient));
end; $$;

create or replace function public.dm_block(p_peer text, p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare pid uuid := public.dm_peer_id(p_peer);
begin
  if auth.uid() is null or pid is null then return; end if;
  if p_on then insert into public.dm_blocks(user_id, blocked) values (auth.uid(), pid) on conflict do nothing;
  else delete from public.dm_blocks where user_id = auth.uid() and blocked = pid; end if;
end; $$;

create or replace function public.dm_find(p_q text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('username', username, 'name', name, 'look', look) order by username), '[]'::jsonb)
  from (select username, name, look from public.profiles
        where char_length(lower(trim(p_q))) >= 2 and left(username, char_length(lower(trim(p_q)))) = lower(trim(p_q))
          and not hidden and user_id <> coalesce(auth.uid(), '00000000-0000-0000-0000-000000000000'::uuid)
        order by username limit 8) x;
$$;

create or replace function public.dm_set_open(p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set dm_open = p_on where user_id = auth.uid();
$$;

create or replace function public.dm_device_register(p_key text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or char_length(coalesce(p_key, '')) < 32 then raise exception 'Chave inválida.'; end if;
  insert into public.dm_devices(key_hash, user_id, last_check) values (encode(sha256(convert_to(p_key, 'UTF8')), 'hex'), auth.uid(), now())
  on conflict (key_hash) do update set user_id = excluded.user_id, last_check = now();
end; $$;

create or replace function public.dm_device_forget(p_key text) returns void
language sql security definer set search_path = '' as $$
  delete from public.dm_devices where key_hash = encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex') and user_id = auth.uid();
$$;

-- chamada pelo APK em segundo plano (sem login): só a chave do aparelho
create or replace function public.dm_poll(p_key text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare h text := encode(sha256(convert_to(coalesce(p_key, ''), 'UTF8')), 'hex'); d public.dm_devices; n int; m public.dm_messages; pr public.profiles;
begin
  select * into d from public.dm_devices where key_hash = h;
  if d.key_hash is null then return jsonb_build_object('n', 0, 'gone', true); end if;
  select count(*) into n from public.dm_messages x
  where x.recipient = d.user_id and x.read_at is null and x.created_at > d.last_check
    and not exists(select 1 from public.dm_blocks b where b.user_id = d.user_id and b.blocked = x.sender);
  select * into m from public.dm_messages x
  where x.recipient = d.user_id and x.read_at is null and x.created_at > d.last_check
    and not exists(select 1 from public.dm_blocks b where b.user_id = d.user_id and b.blocked = x.sender)
  order by x.id desc limit 1;
  update public.dm_devices set last_check = now() where key_hash = h;
  if n = 0 then return jsonb_build_object('n', 0); end if;
  select * into pr from public.profiles where user_id = m.sender;
  return jsonb_build_object('n', n, 'peer', pr.username, 'name', pr.name, 'kind', m.kind);
end; $$;

revoke execute on function public.dm_me(), public.dm_threads(), public.dm_history(text, bigint, int), public.dm_send(text, text, text, jsonb),
  public.dm_read(text), public.dm_answer(bigint, boolean), public.dm_cancel(bigint), public.dm_block(text, boolean), public.dm_find(text),
  public.dm_set_open(boolean), public.dm_device_register(text), public.dm_device_forget(text) from public, anon;
grant execute on function public.dm_me(), public.dm_threads(), public.dm_history(text, bigint, int), public.dm_send(text, text, text, jsonb),
  public.dm_read(text), public.dm_answer(bigint, boolean), public.dm_cancel(bigint), public.dm_block(text, boolean), public.dm_find(text),
  public.dm_set_open(boolean), public.dm_device_register(text), public.dm_device_forget(text) to authenticated;
revoke execute on function public.dm_poll(text) from public;
grant execute on function public.dm_poll(text) to anon, authenticated;

-- ---------------------------------------------------------------- quem está online agora
-- Com o jogo aberto, cada um avisa a cada ~45 s (live_ping) e recebe de volta quem também está.
-- Some da lista quem: escondeu o perfil, desligou "aparecer online", bloqueou você (ou você a ele),
-- ou só aceita mensagem de conhecidos e nunca falou com você.
alter table public.profiles add column if not exists live_at timestamptz;
alter table public.profiles add column if not exists live_st text not null default 'livre';
alter table public.profiles add column if not exists live_hide boolean not null default false;
create index if not exists profiles_live_at on public.profiles(live_at);

create or replace function public.live_ping(p_st text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare me uuid := auth.uid(); hide boolean;
begin
  if me is null then raise exception 'Entre na sua conta para ver quem está online.'; end if;
  update public.profiles
     set live_at = case when p_st = 'off' or live_hide then null else now() end,
         live_st = case when p_st in ('livre', 'partida', 'online') then p_st else live_st end
   where user_id = me
  returning live_hide into hide;
  if p_st = 'off' then return jsonb_build_object('hide', coalesce(hide, false), 'list', '[]'::jsonb); end if;
  return jsonb_build_object('hide', coalesce(hide, false), 'list', coalesce((
    select jsonb_agg(jsonb_build_object('username', x.username, 'name', x.name, 'look', x.look, 'st', x.live_st, 'or', x.online_rating) order by x.live_at desc)
    from (select p.username, p.name, p.look, p.live_st, p.online_rating, p.live_at from public.profiles p
          where p.live_at > now() - interval '100 seconds' and p.user_id <> me and not p.hidden and not p.live_hide
            and not exists(select 1 from public.dm_blocks b where (b.user_id = me and b.blocked = p.user_id) or (b.user_id = p.user_id and b.blocked = me))
            and (p.dm_open or exists(select 1 from public.dm_messages m where m.sender = p.user_id and m.recipient = me))
          order by p.live_at desc limit 50) x), '[]'::jsonb));
end; $$;

create or replace function public.live_set_hide(p_on boolean) returns void
language sql security definer set search_path = '' as $$
  update public.profiles set live_hide = p_on, live_at = case when p_on then null else live_at end where user_id = auth.uid();
$$;

revoke execute on function public.live_ping(text), public.live_set_hide(boolean) from public, anon;
grant execute on function public.live_ping(text), public.live_set_hide(boolean) to authenticated;

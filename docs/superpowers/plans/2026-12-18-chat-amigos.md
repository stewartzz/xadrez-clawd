# Chat fora da partida — Plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Objetivo:** mensagens entre jogadores com conta, convite para jogar, "digitando…", avisos dentro do jogo e notificação no Android com o app fechado.

**Arquitetura:**
- O Supabase guarda as mensagens. Todas as regras ficam em funções SQL `security definer`; as tabelas não são lidas direto pelo cliente.
- Um "toque" MQTT sem conteúdo, no broker de índice 0 (`brokers()[0]`), acorda o app de quem recebe. O "digitando" usa o mesmo canal.
- O plano B é buscar a cada 30 s e ao voltar ao app.
- No Android, um JobScheduler periódico de 15 min chama `dm_poll` com uma chave do aparelho e mostra a notificação.

**Tecnologias:** Preact + TypeScript, Supabase (PostgREST RPC), cliente MQTT próprio (`src/online/mqtt.ts`), Java no APK (JobScheduler, Notification).

**Desenho:** `docs/superpowers/specs/2026-12-18-chat-amigos-design.md`

**Convenções:**
- Testes: `npm test` (rolldown + node --test, arquivos em `tests/*.test.ts`).
- Tipos: `npx tsc --noEmit -p .`.
- Build: `npm run build`.
- Commits com `git -c user.name=Claude -c user.email=noreply@anthropic.com commit`, terminando com as linhas de atribuição da sessão.

## Mapa de arquivos

| Arquivo | Responsabilidade |
|---|---|
| `supabase/schema.sql` (fim) | tabelas `dm_*`, colunas em `profiles`, funções `dm_*` |
| `src/social/dm.ts` (novo) | lógica pura: tipos, merge, estado do convite, relógio do digitando, toque, contagem |
| `src/social/dmApi.ts` (novo) | chamadas RPC (`dm_me`, `dm_threads`, `dm_history`, `dm_send`…) |
| `src/social/inbox.ts` (novo) | serviço: liga/desliga com a sessão, MQTT, busca, store `useInbox`, ações |
| `src/screens/Messages.tsx` (novo) | tela de conversas e conversa aberta |
| `src/ui/DmToast.tsx` (novo) | pop-up de mensagem nova |
| `src/ui/synth.ts`, `src/ui/sound.ts` | som `dm` |
| `src/app.tsx` | rota, item no menu, aba "Chat", bolinha, `startInbox`, `DmToast` |
| `src/screens/Ranking.tsx` | botão "Mensagem" no perfil |
| `src/screens/Settings.tsx` | card "Mensagens" na aba Conta |
| `src/screens/Online.tsx` | ao sair da sala, cancela o convite pendente dela |
| `src/styles.css` | estilos `.dm*` |
| `tests/dm.test.ts` (novo) | testes da lógica pura |
| `android/.../DmJob.java` (novo), `MainActivity.java`, `AndroidManifest.xml`, `android/native-version` | notificação com o app fechado |

---

### Tarefa 1: Banco (SQL) e smoke test

**Arquivos:** modificar `supabase/schema.sql` (acrescentar no fim).

- [ ] **Passo 1: acrescentar o bloco SQL**

```sql path=supabase/schema-dm.sql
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
```

O bloco é extraído para `supabase/schema-dm.sql`, anexado ao fim de `supabase/schema.sql` com `cat`, e depois o arquivo temporário é apagado.

- [ ] **Passo 2: aplicar no projeto** pela API de gerenciamento (o proxy injeta a credencial):

```bash
python3 -c "import json;print(json.dumps({'query':open('supabase/schema-dm.sql').read()}))" > /tmp/claude-0/s/552724429079/scratchpad/dm.json
curl -s -X POST https://api.supabase.com/v1/projects/zgflmbtjekqzojewfvfm/database/query -H 'Content-Type: application/json' --data @/tmp/claude-0/s/552724429079/scratchpad/dm.json
```

Esperado: `[]`, sem `"message"` de erro.

- [ ] **Passo 3: smoke test com duas contas** (`teste_a_<n>`, `teste_b_<n>`), feito em Node com fetch:
  1. Criar as contas pelo `/auth/v1/signup`.
  2. A chama `dm_me`; A chama `dm_send` para B com o texto "oi".
  3. B chama `dm_threads`. Esperado: unread 1 e "oi".
  4. B chama `dm_read`; A chama `dm_history`. Esperado: `read: true`.
  5. B chama `dm_block(A, true)`; A chama `dm_send`. Esperado: erro "Não dá para mandar…".
  6. A manda 21 mensagens seguidas (com o bloqueio desfeito). Esperado: a 21ª falha com "Calma!".
  7. Convite com código "ABC234": B chama `dm_answer(true)`. Esperado: `state accepted`.
  8. Registrar um aparelho com uma chave de 64 hex e chamar `dm_poll` como anon. Esperado: `n` igual às não lidas.
  9. Apagar as contas: `delete from auth.users where email like 'teste\_%@xadrez-clawd.invalid'`, pela API de gerenciamento.

- [ ] **Passo 4: commit** "Banco: mensagens entre jogadores (dm_*)".

---

### Tarefa 2: Lógica pura (`src/social/dm.ts`) com TDD

- [ ] **Passo 1: testes que falham**

```ts path=tests/dm.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inviteState, mergeMsgs, totalUnread, TypingClock, parsePing, preview, INVITE_MS, TYPING_MS, type DmMsg, type DmThread } from '../src/social/dm';

const msg = (id: number, over: Partial<DmMsg> = {}): DmMsg => ({ id, mine: false, kind: 'text', body: 'oi ' + id, invite: null, state: null, at: new Date(1_000_000 + id * 1000).toISOString(), read: false, ...over });
const thread = (u: string, unread: number, blocked = false): DmThread => ({ username: u, name: u, look: {}, inbox: null, last: msg(1), unread, blocked });

test('convite vence em 10 minutos; os outros estados ficam como estão', () => {
  const m = msg(1, { kind: 'invite', state: 'pending', invite: { code: 'ABC234', tc: null } });
  const t0 = Date.parse(m.at);
  assert.equal(inviteState(m, t0 + INVITE_MS - 1), 'pending');
  assert.equal(inviteState(m, t0 + INVITE_MS), 'expired');
  assert.equal(inviteState({ ...m, state: 'accepted' }, t0 + INVITE_MS * 3), 'accepted');
  assert.equal(inviteState(msg(2)), null);
});

test('juntar mensagens: sem duplicar, em ordem, a versão nova vence e as locais pendentes ficam', () => {
  const local = [msg(1), msg(2), { ...msg(-5), pending: true }];
  const remote = [{ ...msg(2), read: true }, msg(3)];
  const out = mergeMsgs(local, remote);
  assert.deepEqual(out.map((m) => m.id), [1, 2, 3, -5]);
  assert.equal(out.find((m) => m.id === 2)!.read, true);
});

test('não lidas somam as conversas, menos as bloqueadas', () => {
  assert.equal(totalUnread([thread('a', 2), thread('b', 3), thread('c', 4, true)]), 5);
});

test('digitando some 5 s depois do último toque', () => {
  const c = new TypingClock();
  c.hit('ana', 1000);
  assert.equal(c.isTyping('ana', 1000 + TYPING_MS - 1), true);
  assert.equal(c.isTyping('ana', 1000 + TYPING_MS), false);
  c.hit('ana', 2000); c.clear('ana');
  assert.equal(c.isTyping('ana', 2001), false);
});

test('toque: só "new" ou "typing" de alguém conhecido', () => {
  const known = new Set(['ana']);
  assert.deepEqual(parsePing('{"k":"new"}', known), { k: 'new' });
  assert.deepEqual(parsePing('{"k":"typing","from":"ana"}', known), { k: 'typing', from: 'ana' });
  assert.equal(parsePing('{"k":"typing","from":"zeca"}', known), null);
  assert.equal(parsePing('lixo', known), null);
  assert.equal(parsePing('{"k":"hack"}', known), null);
});

test('prévia da última mensagem', () => {
  assert.equal(preview(msg(1, { body: 'bora jogar' })), 'bora jogar');
  assert.equal(preview(msg(1, { mine: true, body: 'oi' })), 'você: oi');
  assert.equal(preview(msg(1, { kind: 'invite', state: 'pending', invite: { code: 'ABC234', tc: null } }), Date.parse(msg(1).at)), 'convite para jogar');
  assert.equal(preview(msg(1, { kind: 'invite', mine: true, state: 'accepted', invite: { code: 'ABC234', tc: null } })), 'você: convite (aceito)');
});
```

- [ ] **Passo 2:** `npm test`. Esperado: falha, porque o módulo `src/social/dm` não existe.

- [ ] **Passo 3: implementação**

```ts path=src/social/dm.ts
// Mensagens entre jogadores: tipos e regras sem rede (testáveis).
import type { TC } from '../online/room';
import type { Look } from '../sync/social';

export type InviteState = 'pending' | 'accepted' | 'declined' | 'canceled' | 'expired';
export interface DmInvite { code: string; tc: TC | null }
export interface DmMsg {
  id: number; mine: boolean; kind: 'text' | 'invite'; body: string; invite: DmInvite | null;
  state: InviteState | null; at: string; read: boolean;
  /** só no aparelho: enviando / falhou */
  pending?: boolean; failed?: boolean;
}
export interface DmPeer { username: string; name: string; look: Look; inbox: string | null; blocked: boolean }
export interface DmThread extends DmPeer { last: DmMsg; unread: number }

export const INVITE_MS = 10 * 60_000;
export const TYPING_MS = 5000;
export const TYPING_EVERY_MS = 3000;
export const MAX_LEN = 300;
export const inboxTopic = (inbox: string) => `xadrezclawd/v1/dm/${inbox}`;

export function inviteState(m: DmMsg, now = Date.now()): InviteState | null {
  if (m.kind !== 'invite') return null;
  const s = m.state ?? 'pending';
  return s === 'pending' && now - Date.parse(m.at) >= INVITE_MS ? 'expired' : s;
}

/** Junta por id (a versão de `b` vence), em ordem; as locais (id < 0) ficam no fim. */
export function mergeMsgs(a: DmMsg[], b: DmMsg[]): DmMsg[] {
  const by = new Map<number, DmMsg>();
  for (const m of a) by.set(m.id, m);
  for (const m of b) by.set(m.id, m);
  const all = [...by.values()];
  return [...all.filter((m) => m.id > 0).sort((x, y) => x.id - y.id), ...all.filter((m) => m.id < 0)];
}

export const totalUnread = (t: DmThread[]) => t.reduce((n, x) => n + (x.blocked ? 0 : x.unread), 0);

export class TypingClock {
  private until = new Map<string, number>();
  hit(user: string, now = Date.now()) { this.until.set(user, now + TYPING_MS); }
  clear(user: string) { this.until.delete(user); }
  isTyping(user: string, now = Date.now()) { return (this.until.get(user) ?? 0) > now; }
}

export type Ping = { k: 'new' } | { k: 'typing'; from: string };
export function parsePing(raw: string, known: Set<string>): Ping | null {
  try {
    const p = JSON.parse(raw);
    if (p?.k === 'new') return { k: 'new' };
    if (p?.k === 'typing' && typeof p.from === 'string' && known.has(p.from)) return { k: 'typing', from: p.from };
  } catch { /* */ }
  return null;
}

const STATE_TXT: Record<InviteState, string> = { pending: '', accepted: ' (aceito)', declined: ' (recusado)', canceled: ' (cancelado)', expired: ' (expirou)' };
export function preview(m: DmMsg, now = Date.now()): string {
  const who = m.mine ? 'você: ' : '';
  if (m.kind === 'invite') { const s = inviteState(m, now)!; return s === 'pending' && !m.mine ? 'convite para jogar' : `${who}convite${STATE_TXT[s]}`; }
  return who + m.body;
}
```

- [ ] **Passo 4:** `npm test`. Esperado: todos passam.
- [ ] **Passo 5: commit** "Mensagens: regras sem rede (dm.ts) com testes".

---

### Tarefa 3: Chamadas ao servidor (`src/social/dmApi.ts`)

```ts path=src/social/dmApi.ts
// Chamadas das funções dm_* do Supabase (sempre com login).
import { call } from '../sync/cloud';
import type { DmMsg, DmPeer, DmThread, DmInvite } from './dm';
import type { Look } from '../sync/social';

const rpc = (f: string, body: unknown = {}) => call('/rest/v1/rpc/' + f, { method: 'POST', auth: true, body: JSON.stringify(body) });

export const dmMe = (): Promise<{ inbox: string; open: boolean }> => rpc('dm_me');
export const dmThreads = (): Promise<DmThread[]> => rpc('dm_threads').then((r) => r ?? []);
export const dmHistory = (peer: string, before?: number): Promise<{ peer: DmPeer; msgs: DmMsg[] }> =>
  rpc('dm_history', { p_peer: peer, p_before: before ?? null, p_lim: 50 });
export const dmSendText = (peer: string, body: string): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_send', { p_peer: peer, p_kind: 'text', p_body: body, p_invite: null });
export const dmSendInvite = (peer: string, invite: DmInvite): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_send', { p_peer: peer, p_kind: 'invite', p_body: '', p_invite: invite });
export const dmRead = (peer: string) => rpc('dm_read', { p_peer: peer });
export const dmAnswer = (id: number, accept: boolean): Promise<{ msg: DmMsg; inbox: string }> => rpc('dm_answer', { p_id: id, p_accept: accept });
export const dmCancel = (id: number): Promise<{ msg: DmMsg; inbox: string } | null> => rpc('dm_cancel', { p_id: id });
export const dmBlock = (peer: string, on: boolean) => rpc('dm_block', { p_peer: peer, p_on: on });
export const dmFind = (q: string): Promise<{ username: string; name: string; look: Look }[]> => rpc('dm_find', { p_q: q }).then((r) => r ?? []);
export const dmSetOpen = (on: boolean) => rpc('dm_set_open', { p_on: on });
export const dmDeviceRegister = (key: string) => rpc('dm_device_register', { p_key: key });
export const dmDeviceForget = (key: string) => rpc('dm_device_forget', { p_key: key });
```

- [ ] `npx tsc --noEmit -p .`, depois commit junto com a Tarefa 4.

---

### Tarefa 4: Serviço (`src/social/inbox.ts`)

```ts path=src/social/inbox.ts
// Caixa de mensagens: liga com a conta, escuta o "toque" MQTT e busca o que é novo.
import { useEffect, useState } from 'preact/hooks';
import { Mqtt } from '../online/mqtt';
import { brokers, Room, type TC } from '../online/room';
import { cloudInfo, onCloud } from '../sync/cloud';
import { update } from '../store';
import { go, toast } from '../ui/common';
import { myPlayer } from '../online/me';
import * as api from './dmApi';
import { inboxTopic, mergeMsgs, parsePing, totalUnread, TypingClock, TYPING_EVERY_MS, type DmMsg, type DmPeer, type DmThread } from './dm';

export interface Conv { peer: string; info: DmPeer | null; msgs: DmMsg[]; more: boolean; loading: boolean; error?: string }
export interface InboxState { on: boolean; me: { inbox: string; open: boolean } | null; threads: DmThread[]; conv: Conv | null; unread: number; v: number }

const EMPTY: InboxState = { on: false, me: null, threads: [], conv: null, unread: 0, v: 0 };
let st: InboxState = EMPTY;
const subs = new Set<() => void>();
const newSubs = new Set<(t: DmThread) => void>();
export const typing = new TypingClock();
let mq: Mqtt | null = null;
let poll = 0;
let user = '';
let firstLoad = true;
let localId = -1;
let lastTypingSent = 0;
const typingTimers = new Map<string, number>();

function set(p: Partial<InboxState>) {
  st = { ...st, ...p, v: st.v + 1 };
  st.unread = totalUnread(st.threads);
  subs.forEach((f) => f());
}
export const inboxState = () => st;
export function useInbox(): InboxState {
  const [, f] = useState(0);
  useEffect(() => { const h = () => f((x) => x + 1); subs.add(h); return () => { subs.delete(h); }; }, []);
  return st;
}
/** Mensagem nova recebida (para o pop-up). */
export function onDmNew(f: (t: DmThread) => void) { newSubs.add(f); return () => { newSubs.delete(f); }; }

export function startInbox() {
  const sync = () => {
    const u = cloudInfo().session?.username ?? '';
    if (u === user) return;
    stop();
    if (u) void boot(u);
  };
  onCloud(sync);
  sync();
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && st.on) void refresh(); });
}

async function boot(u: string) {
  user = u; firstLoad = true;
  set({ on: true });
  try {
    const me = await api.dmMe();
    if (user !== u) return;
    set({ me });
    connect(me.inbox);
  } catch { /* sem rede: a busca periódica tenta de novo */ }
  await refresh();
  poll = window.setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 30_000);
}

function stop() {
  user = '';
  clearInterval(poll);
  mq?.close();
  mq = null;
  st = { ...EMPTY, v: st.v + 1 };
  subs.forEach((f) => f());
}

function connect(inbox: string) {
  mq = new Mqtt({
    url: brokers()[0].url,
    onMessage: (m) => {
      const ping = parsePing(m.payload, new Set(st.threads.map((t) => t.username).concat(st.conv ? [st.conv.peer] : [])));
      if (!ping) return;
      if (ping.k === 'new') void refresh();
      else typingHit(ping.from);
    },
  });
  mq.subscribe(inboxTopic(inbox), 0);
}

function typingHit(from: string) {
  typing.hit(from);
  set({});
  clearTimeout(typingTimers.get(from));
  typingTimers.set(from, window.setTimeout(() => set({}), 5100));
}

function ping(inbox: string | null | undefined, body: object) {
  if (inbox && mq) mq.publish(inboxTopic(inbox), JSON.stringify(body), { qos: 0 });
}

/** Busca as conversas; avisa o que chegou de novo. */
export async function refresh() {
  if (!st.on) return;
  let threads: DmThread[];
  try { threads = await api.dmThreads(); } catch { return; }
  const before = new Map(st.threads.map((t) => [t.username, t.last.id]));
  const fresh = threads.filter((t) => !t.last.mine && !t.blocked && t.unread > 0 && (before.get(t.username) ?? 0) < t.last.id);
  set({ threads });
  if (!firstLoad) for (const t of fresh) { typing.clear(t.username); if (st.conv?.peer !== t.username) newSubs.forEach((f) => f(t)); }
  firstLoad = false;
  const open = st.conv;
  if (open && threads.some((t) => t.username === open.peer && t.last.id !== open.msgs.filter((m) => m.id > 0).at(-1)?.id)) await loadConv(open.peer, true);
}

/** Abre (ou recarrega) a conversa com alguém. */
export async function loadConv(peer: string, quiet = false) {
  peer = peer.toLowerCase();
  const same = st.conv?.peer === peer;
  if (!same || !quiet) set({ conv: { peer, info: same ? st.conv!.info : null, msgs: same ? st.conv!.msgs : [], more: false, loading: !same } });
  try {
    const h = await api.dmHistory(peer);
    if (st.conv?.peer !== peer) return;
    set({ conv: { peer, info: h.peer, msgs: mergeMsgs(st.conv.msgs, [...h.msgs].reverse()), more: h.msgs.length >= 50, loading: false } });
    const t = st.threads.find((x) => x.username === peer);
    if (h.msgs.some((m) => !m.mine && !m.read)) {
      await api.dmRead(peer).catch(() => {});
      if (t) set({ threads: st.threads.map((x) => (x.username === peer ? { ...x, unread: 0 } : x)) });
      ping(h.peer.inbox, { k: 'new' }); // o outro vê o "visto"
    }
  } catch (e: any) {
    if (st.conv?.peer === peer) set({ conv: { ...st.conv, loading: false, error: e?.message || 'Não deu para abrir a conversa.' } });
  }
}
export function closeConv() { if (st.conv) set({ conv: null }); }

export async function loadOlder() {
  const c = st.conv;
  const oldest = c?.msgs.find((m) => m.id > 0)?.id;
  if (!c || !oldest) return;
  const h = await api.dmHistory(c.peer, oldest);
  if (st.conv?.peer !== c.peer) return;
  set({ conv: { ...st.conv, msgs: mergeMsgs(st.conv.msgs, [...h.msgs].reverse()), more: h.msgs.length >= 50 } });
}

function putMsg(peer: string, m: DmMsg, replaceId?: number) {
  if (st.conv?.peer !== peer) return;
  const msgs = st.conv.msgs.filter((x) => x.id !== replaceId);
  set({ conv: { ...st.conv, msgs: mergeMsgs(msgs, [m]) } });
}

export async function sendText(peer: string, text: string) {
  const body = text.trim().slice(0, 300);
  if (!body) return;
  const tmp: DmMsg = { id: localId--, mine: true, kind: 'text', body, invite: null, state: null, at: new Date().toISOString(), read: false, pending: true };
  putMsg(peer, tmp);
  lastTypingSent = 0;
  try {
    const r = await api.dmSendText(peer, body);
    putMsg(peer, r.msg, tmp.id);
    ping(r.inbox, { k: 'new' });
    void refresh();
  } catch (e: any) {
    putMsg(peer, { ...tmp, pending: false, failed: true }, tmp.id);
    toast(e?.message || 'Não deu para mandar.');
  }
}
export function retry(peer: string, m: DmMsg) {
  if (st.conv?.peer === peer) set({ conv: { ...st.conv, msgs: st.conv.msgs.filter((x) => x.id !== m.id) } });
  void sendText(peer, m.body);
}

/** No máximo um toque de "digitando" a cada 3 s. */
export function sendTyping(peer: string) {
  const now = Date.now();
  if (now - lastTypingSent < TYPING_EVERY_MS) return;
  lastTypingSent = now;
  const inbox = st.conv?.peer === peer ? st.conv.info?.inbox : st.threads.find((t) => t.username === peer)?.inbox;
  ping(inbox, { k: 'typing', from: user });
}

/** Convites que eu mandei, por sala (para cancelar se eu sair da sala). */
const myInvites = new Map<string, number>();

export async function sendInvite(peer: string, tc: TC | null) {
  let room: Room;
  try { room = await Room.create(myPlayer(), { tc, color: 'r', listed: false }, () => { /* a tela da sala assume */ }); }
  catch { toast('Não consegui criar a sala. Confira a internet.'); return; }
  update((s) => { s.online.room = room.code; });
  try {
    const r = await api.dmSendInvite(peer, { code: room.code, tc });
    myInvites.set(room.code, r.msg.id);
    ping(r.inbox, { k: 'new' });
    go('online/' + room.code);
  } catch (e: any) {
    room.leave();
    update((s) => { s.online.room = null; });
    toast(e?.message || 'Não deu para mandar o convite.');
  }
}

export async function answerInvite(m: DmMsg, accept: boolean) {
  try {
    const r = await api.dmAnswer(m.id, accept);
    if (st.conv) putMsg(st.conv.peer, r.msg, m.id);
    ping(r.inbox, { k: 'new' });
    void refresh();
    if (accept && m.invite) go('online/' + m.invite.code);
  } catch (e: any) {
    toast(e?.message || 'Esse convite não vale mais.');
    void refresh();
    if (st.conv) void loadConv(st.conv.peer, true);
  }
}

export async function cancelInvite(id: number) {
  try {
    const r = await api.dmCancel(id);
    if (r) { if (st.conv) putMsg(st.conv.peer, r.msg, id); ping(r.inbox, { k: 'new' }); }
  } catch { /* */ }
}
/** A sala onde eu esperava o amigo fechou: o convite deixa de valer. */
export function cancelInviteForRoom(code: string) {
  const id = myInvites.get(code);
  if (id) { myInvites.delete(code); void cancelInvite(id); }
}

export async function setBlocked(peer: string, on: boolean) {
  try {
    await api.dmBlock(peer, on);
    toast(on ? 'Bloqueado. Essa pessoa não te manda mais nada.' : 'Desbloqueado.');
    await refresh();
    if (st.conv?.peer === peer) await loadConv(peer, true);
  } catch (e: any) { toast(e?.message || 'Não deu.'); }
}

export async function setOpen(on: boolean) {
  await api.dmSetOpen(on);
  if (st.me) set({ me: { ...st.me, open: on } });
}
```

**Antes:** mover `myPlayer()` de `src/screens/Online.tsx` para `src/online/me.ts` (mesmo código e mesmos imports: `getState`, `update`, `randomId`, `acctTag`, `cloudInfo`, `onlineRatingCached`, `shownAcc`). O `Online.tsx` passa a fazer `import { myPlayer } from '../online/me'` e `export { myPlayer }`, para manter quem já importa de lá.

- [ ] `npx tsc --noEmit -p .` sem erros, depois commit "Mensagens: serviço da caixa (MQTT + busca) e chamadas ao servidor".

---

### Tarefa 5: Tela de mensagens, menu e estilos

**Depende de:** `src/ui/DmNotify.tsx` (Tarefa 7), que é importado aqui. Criar esse arquivo junto com esta tarefa.

**Arquivos:** criar `src/screens/Messages.tsx`; modificar `src/app.tsx` e `src/styles.css`.

```tsx path=src/screens/Messages.tsx
// Mensagens entre jogadores (fora da partida): conversas, conversa aberta e convite para jogar.
import { useEffect, useRef, useState } from 'preact/hooks';
import { Clawd } from '../ui/pixel';
import { Icon, Modal, go } from '../ui/common';
import { Px } from '../ui/px';
import { TimePicker } from '../ui/TimePicker';
import { useCloud } from '../ui/Account';
import { useStore } from '../store';
import { parseClock } from '../data/clocks';
import { timeAgo } from './Ranking';
import { tcLabel } from './Online';
import { dmFind } from '../social/dmApi';
import { inviteState, preview, MAX_LEN, type DmMsg, type DmThread } from '../social/dm';
import { useInbox, loadConv, closeConv, loadOlder, sendText, sendTyping, sendInvite, answerInvite, cancelInvite, setBlocked, retry, typing } from '../social/inbox';
import { DmNotifyNudge } from '../ui/DmNotify';

export function Messages({ peer }: { peer?: string }) {
  const cloud = useCloud();
  const ib = useInbox();
  useEffect(() => { if (peer && cloud.session) void loadConv(peer); else closeConv(); }, [peer, !!cloud.session]);
  if (!cloud.session) {
    return (
      <div class="dm-empty card">
        <Px n="chat" />
        <h2>Converse com outros jogadores</h2>
        <p class="muted">Mande mensagens e convites para jogar. Para isso, entre ou crie uma conta (é rapidinho e não pede e-mail).</p>
        <a class="btn primary" href="#/ajustes/conta">Entrar ou criar conta</a>
      </div>
    );
  }
  return (
    <div class={`dm${peer ? ' dm-on' : ''}`}>
      <aside class="dm-side card">
        <h1>Mensagens</h1>
        <FindUser />
        <DmNotifyNudge />
        <div class="dm-threads">
          {!ib.threads.length && <p class="muted small">Nenhuma conversa ainda. Procure um @usuário acima ou toque em "Mensagem" no perfil de alguém no Ranking.</p>}
          {ib.threads.map((t) => <ThreadRow key={t.username} t={t} on={t.username === peer} />)}
        </div>
      </aside>
      <section class="dm-main card">{peer ? <Conversation peer={peer.toLowerCase()} /> : <p class="muted dm-pick">Escolha uma conversa ou procure um @usuário.</p>}</section>
    </div>
  );
}

function ThreadRow({ t, on }: { t: DmThread; on: boolean }) {
  const typ = typing.isTyping(t.username);
  return (
    <a class={`dm-row${on ? ' on' : ''}${t.unread && !t.blocked ? ' unread' : ''}`} href={'#/mensagens/' + t.username}>
      <span class="dm-av"><Clawd color={t.look.color} acc={t.look.acc} mood="idle" fit="auto" /></span>
      <span class="dm-ln">
        <b>{t.name || t.username}</b>
        <small class={typ ? 'dm-typing' : ''}>{t.blocked ? 'bloqueado' : typ ? 'digitando…' : preview(t.last)}</small>
      </span>
      <span class="dm-meta">
        <small>{timeAgo(Date.parse(t.last.at))}</small>
        {t.unread > 0 && !t.blocked && <i class="dm-badge">{t.unread}</i>}
      </span>
    </a>
  );
}

function FindUser() {
  const [q, setQ] = useState('');
  const [res, setRes] = useState<{ username: string; name: string; look: any }[]>([]);
  useEffect(() => {
    const v = q.trim().replace(/^@/, '').toLowerCase();
    if (v.length < 2) { setRes([]); return; }
    const t = setTimeout(() => { dmFind(v).then(setRes).catch(() => setRes([])); }, 250);
    return () => clearTimeout(t);
  }, [q]);
  const open = (u: string) => { setQ(''); setRes([]); go('mensagens/' + u); };
  return (
    <form class="dm-find" onSubmit={(e) => { e.preventDefault(); const v = q.trim().replace(/^@/, '').toLowerCase(); if (v) open(res[0]?.username ?? v); }}>
      <input type="search" placeholder="@usuário" value={q} onInput={(e) => setQ((e.target as HTMLInputElement).value)} aria-label="Procurar @usuário" autocomplete="off" autocapitalize="none" />
      {res.length > 0 && (
        <div class="dm-sug" role="listbox">
          {res.map((r) => (
            <button key={r.username} type="button" role="option" onClick={() => open(r.username)}>
              <span class="dm-av sm"><Clawd color={r.look?.color} acc={r.look?.acc} mood="idle" fit="auto" /></span>
              <b>{r.name || r.username}</b><small>@{r.username}</small>
            </button>
          ))}
        </div>
      )}
    </form>
  );
}

function Conversation({ peer }: { peer: string }) {
  const ib = useInbox();
  const s = useStore();
  const c = ib.conv?.peer === peer ? ib.conv : null;
  const [text, setText] = useState('');
  const [inviting, setInviting] = useState(false);
  const [tc, setTc] = useState(s.online.tc);
  const [menu, setMenu] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const lastId = c?.msgs.at(-1)?.id;
  useEffect(() => { const el = listRef.current; if (el) el.scrollTop = el.scrollHeight; }, [lastId, peer]);
  useEffect(() => { setText(''); setMenu(false); }, [peer]);

  const info = c?.info;
  const typ = typing.isTyping(peer);
  const lastMineRead = [...(c?.msgs ?? [])].reverse().find((m) => m.mine && m.id > 0);
  const send = () => { const v = text.trim(); if (!v) return; setText(''); void sendText(peer, v); };
  const doInvite = () => { setInviting(false); const p = parseClock(tc); void sendInvite(peer, p ? { base: p.min * 60e3, inc: p.inc * 1e3 } : null); };

  return (
    <div class="dm-conv">
      <header class="dm-head">
        <a class="btn icon ghost dm-back" href="#/mensagens" aria-label="Voltar para as conversas"><Icon name="prev" /></a>
        <span class="dm-av"><Clawd color={info?.look.color} acc={info?.look.acc} mood={typ ? 'think' : 'idle'} fit="auto" /></span>
        <div class="grow">
          <b>{info?.name || peer}</b>
          <small class={typ ? 'dm-typing' : 'muted'}>{typ ? 'digitando…' : '@' + peer}</small>
        </div>
        {!info?.blocked && <button class="btn sm primary" onClick={() => setInviting(true)}><Icon name="play" /> Convidar</button>}
        <div class="dm-menu">
          <button class="btn icon ghost" onClick={() => setMenu(!menu)} aria-label="Mais opções" aria-expanded={menu}>⋯</button>
          {menu && (
            <div class="dm-menu-pop" onClick={() => setMenu(false)}>
              <a href={'#/jogador/' + peer}>Ver perfil</a>
              <button type="button" onClick={() => setBlocked(peer, !info?.blocked)}>{info?.blocked ? 'Desbloquear' : 'Bloquear'}</button>
            </div>
          )}
        </div>
      </header>

      <div class="dm-list" ref={listRef} aria-live="polite">
        {c?.loading && <p class="muted small">carregando…</p>}
        {c?.error && <p class="small" style={{ color: 'var(--red)' }}>{c.error}</p>}
        {c?.more && <button class="btn sm ghost dm-older" onClick={() => loadOlder()}>mensagens mais antigas</button>}
        {c && !c.loading && !c.msgs.length && !c.error && <p class="muted small">Diga oi para {info?.name || '@' + peer}!</p>}
        {c?.msgs.map((m) => m.kind === 'invite'
          ? <InviteCard key={m.id} m={m} who={info?.name || peer} />
          : (
            <div key={m.id} class={`chat-line${m.mine ? ' mine' : ''}${m.failed ? ' failed' : ''}`}>
              <span class="chat-text">{m.body}</span>
              {m.pending && <small class="dm-st">enviando…</small>}
              {m.failed && <button class="dm-st link" onClick={() => retry(peer, m)}>não enviada · tentar de novo</button>}
              {m === lastMineRead && m.read && <small class="dm-st">visto</small>}
            </div>
          ))}
        {typ && <div class="chat-line"><span class="chat-text dm-dots" aria-label="digitando"><i /><i /><i /></span></div>}
      </div>

      {info?.blocked ? (
        <p class="muted small dm-blocked">Você bloqueou esta pessoa. <button class="link" onClick={() => setBlocked(peer, false)}>Desbloquear</button></p>
      ) : (
        <form class="chat-form dm-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <input type="text" value={text} maxLength={MAX_LEN} placeholder="Escreva uma mensagem…" aria-label="Mensagem"
            onInput={(e) => { setText((e.target as HTMLInputElement).value); sendTyping(peer); }} />
          {text.length > MAX_LEN - 50 && <small class="dm-count mono">{MAX_LEN - text.length}</small>}
          <button class="btn primary" type="submit" disabled={!text.trim()}>Enviar</button>
        </form>
      )}

      {inviting && (
        <Modal onClose={() => setInviting(false)}>
          <div class="dm-invite-modal">
            <h3>Convidar {info?.name || '@' + peer} para jogar</h3>
            <p class="muted small">Eu crio uma sala e mando o convite. Ele vale por 10 minutos.</p>
            <TimePicker value={tc} onChange={setTc} />
            <div class="row" style={{ justifyContent: 'flex-end', gap: 8, marginTop: 14 }}>
              <button class="btn ghost" onClick={() => setInviting(false)}>Agora não</button>
              <button class="btn primary" onClick={doInvite}><Icon name="play" /> Convidar</button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}

function InviteCard({ m, who }: { m: DmMsg; who: string }) {
  const st = inviteState(m)!;
  const tc = m.invite?.tc ?? null;
  return (
    <div class={`dm-invite${m.mine ? ' mine' : ''} st-${st}`}>
      <Icon name="play" />
      <div class="grow">
        <b>{m.mine ? `Você chamou ${who} para jogar` : `${who} te chamou para jogar`}</b>
        <small class="muted">{tcLabel(tc)}{st === 'pending' ? ' · vale por 10 min' : st === 'accepted' ? ' · aceito' : st === 'declined' ? ' · recusado' : st === 'canceled' ? ' · cancelado' : ' · expirou'}</small>
      </div>
      {st === 'pending' && !m.mine && <>
        <button class="btn sm ghost" onClick={() => answerInvite(m, false)}>Agora não</button>
        <button class="btn sm primary" onClick={() => answerInvite(m, true)}>Aceitar</button>
      </>}
      {st === 'pending' && m.mine && <>
        <a class="btn sm" href={'#/online/' + m.invite!.code}>Ir para a sala</a>
        <button class="btn sm ghost" onClick={() => cancelInvite(m.id)}>Cancelar</button>
      </>}
      {st === 'accepted' && <a class="btn sm" href={'#/online/' + m.invite!.code}>Abrir a sala</a>}
    </div>
  );
}
```

**`timeAgo`** precisa ser exportada de `src/screens/Ranking.tsx`; ela já existe lá. Se não estiver exportada, acrescentar `export` na declaração.

**`src/app.tsx`:**
1. Importar `Messages`, `startInbox`, `useInbox` e `DmToast`.
2. Chamar `startInbox()` uma vez, no carregamento do módulo, logo depois dos imports: `startInbox();`.
3. Acrescentar `{ path: 'mensagens', label: 'Mensagens', icon: 'chat' }` em `NAV`, depois de `online`.
4. Trocar `TABS` para `['', 'jogar', 'mensagens', 'aprender', 'puzzles', 'progresso', 'ajustes']`.
5. Na barra de baixo, mostrar o rótulo `Chat` quando `n.path === 'mensagens'`.
6. Acrescentar a rota `case 'mensagens': screen = <Messages peer={r1} />; break;`.
7. No menu lateral e na barra de baixo, depois do ícone: `{n.path === 'mensagens' && ib.unread > 0 && <i class="nav-badge">{ib.unread > 9 ? '9+' : ib.unread}</i>}`, com `const ib = useInbox();` no `App`.
8. Renderizar `<DmToast route={route} />` antes de `<ToastHost />`.

**Ícone `chat`:** acrescentar em `ICONS` (`src/ui/common.tsx`):
`chat: ['XXXXXXXXX', 'X.......X', 'X.XX.XX.X', 'X.......X', 'XXXXXXXXX', '..XX.....', '.XX......', 'XX.......'],`

**CSS** (acrescentar em `src/styles.css`):

```css path=src/styles-dm.css
/* mensagens (fora da partida) */
.dm { display: grid; grid-template-columns: minmax(260px, 340px) 1fr; gap: 16px; align-items: start; height: calc(100vh - 80px); min-height: 480px; }
.dm-side, .dm-main { height: 100%; min-height: 0; display: flex; flex-direction: column; }
.dm-side h1 { margin: 0 0 10px; font-size: 28px; }
.dm-threads { display: flex; flex-direction: column; gap: 2px; overflow-y: auto; margin-top: 10px; min-height: 0; }
.dm-row { display: flex; align-items: center; gap: 10px; padding: 8px; border-radius: 12px; color: inherit; text-decoration: none; }
.dm-row:hover, .dm-row.on { background: var(--bg2, rgba(127,127,127,.12)); }
.dm-row.unread b { color: var(--clay-d, var(--clay)); }
.dm-av { width: 40px; height: 40px; flex: none; display: grid; place-items: center; }
.dm-av .clawd { width: 38px; height: 38px; }
.dm-av.sm { width: 28px; height: 28px; } .dm-av.sm .clawd { width: 26px; height: 26px; }
.dm-ln { display: flex; flex-direction: column; min-width: 0; flex: 1; }
.dm-ln small { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.dm-typing { color: var(--olive, #788C5D) !important; font-style: italic; }
.dm-meta { display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.dm-meta small { color: var(--muted); font-size: 11px; }
.dm-badge, .nav-badge { min-width: 18px; height: 18px; padding: 0 5px; border-radius: 9px; background: var(--clay); color: #fff; font: 700 11px/18px var(--mono, monospace); font-style: normal; text-align: center; }
.nav a { position: relative; }
.nav .nav-badge { margin-left: auto; }
.tabbar a { position: relative; }
.tabbar .nav-badge { position: absolute; top: 2px; left: calc(50% + 6px); }
.dm-find { position: relative; }
.dm-find input { width: 100%; font: inherit; padding: 9px 12px; border-radius: 10px; border: 1px solid var(--line); background: var(--bg); color: var(--ink); }
.dm-sug { position: absolute; z-index: 20; left: 0; right: 0; top: calc(100% + 4px); background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 4px; box-shadow: 0 8px 24px rgba(0,0,0,.18); }
.dm-sug button { display: flex; align-items: center; gap: 8px; width: 100%; padding: 6px 8px; border: 0; background: none; color: inherit; font: inherit; border-radius: 8px; cursor: pointer; text-align: left; }
.dm-sug button:hover { background: var(--bg2, rgba(127,127,127,.12)); }
.dm-sug small { color: var(--muted); }
.dm-main { padding: 0; overflow: hidden; }
.dm-pick { margin: auto; }
.dm-conv { display: flex; flex-direction: column; height: 100%; min-height: 0; }
.dm-head { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-bottom: 1px solid var(--line); }
.dm-head .grow { display: flex; flex-direction: column; min-width: 0; }
.dm-back { display: none; }
.dm-menu { position: relative; }
.dm-menu-pop { position: absolute; right: 0; top: calc(100% + 4px); z-index: 20; background: var(--card); border: 1px solid var(--line); border-radius: 12px; padding: 4px; min-width: 150px; display: flex; flex-direction: column; box-shadow: 0 8px 24px rgba(0,0,0,.18); }
.dm-menu-pop a, .dm-menu-pop button { padding: 8px 10px; border: 0; background: none; color: inherit; font: inherit; text-align: left; border-radius: 8px; text-decoration: none; cursor: pointer; }
.dm-menu-pop a:hover, .dm-menu-pop button:hover { background: var(--bg2, rgba(127,127,127,.12)); }
.dm-list { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 6px; padding: 14px; overscroll-behavior: contain; }
.dm-older { align-self: center; }
.dm-st { font-size: 11px; color: var(--muted); padding: 0 6px; }
.dm-st.link, .link { background: none; border: 0; padding: 0 6px; color: var(--clay); font: inherit; font-size: 11px; cursor: pointer; text-decoration: underline; }
.chat-line.failed .chat-text { opacity: .6; }
.dm-dots { display: inline-flex; gap: 4px; padding: 10px 12px !important; }
.dm-dots i { width: 6px; height: 6px; border-radius: 50%; background: var(--muted); animation: dm-dot 1s infinite steps(2, end); }
.dm-dots i:nth-child(2) { animation-delay: .2s; } .dm-dots i:nth-child(3) { animation-delay: .4s; }
@keyframes dm-dot { 50% { transform: translateY(-3px); } }
.dm-form { padding: 10px 14px; border-top: 1px solid var(--line); align-items: center; }
.dm-count { font-size: 11px; color: var(--muted); }
.dm-blocked { padding: 12px 14px; border-top: 1px solid var(--line); margin: 0; }
.dm-invite { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; align-self: flex-start; max-width: 92%; border: 2px solid var(--clay); border-radius: 14px; padding: 10px 12px; background: var(--card); }
.dm-invite.mine { align-self: flex-end; }
.dm-invite .grow { display: flex; flex-direction: column; min-width: 140px; }
.dm-invite:not(.st-pending):not(.st-accepted) { border-color: var(--line); opacity: .75; }
.dm-invite-modal { display: grid; gap: 8px; max-width: 420px; }
.dm-empty { max-width: 460px; margin: 40px auto; text-align: center; display: grid; gap: 10px; justify-items: center; padding: 28px; }
.dm-empty .px { width: 40px; height: 40px; }
@media (max-width: 860px) {
  .dm { grid-template-columns: 1fr; height: calc(100vh - 150px); }
  .dm.dm-on .dm-side { display: none; }
  .dm:not(.dm-on) .dm-main { display: none; }
  .dm-back { display: inline-grid; }
}
```

- [ ] `npx tsc --noEmit -p .`, `npm run build`, captura da tela (`#/mensagens`) sem login, mostrando o convite para entrar. Commit "Mensagens: tela, menu e aba Chat".

---

### Tarefa 6: Pop-up de mensagem nova, som e sair da sala

```tsx path=src/ui/DmToast.tsx
// Pop-up de mensagem nova (com o jogo aberto). Na partida fica discreto: só o som baixinho.
import { useEffect, useState } from 'preact/hooks';
import { Clawd } from './pixel';
import { go } from './common';
import { onDmNew, answerInvite } from '../social/inbox';
import { preview, type DmThread } from '../social/dm';
import { dmSound } from './sound';

export function DmToast({ route }: { route: string[] }) {
  const [t, setT] = useState<DmThread | null>(null);
  const playing = route[0] === 'partida' || (route[0] === 'online' && !!route[1]);
  useEffect(() => onDmNew((x) => {
    if (route[0] === 'mensagens' && route[1] === x.username) return;
    dmSound(playing);
    if (!playing) setT(x);
  }), [route.join('/'), playing]);
  useEffect(() => { if (!t) return; const h = setTimeout(() => setT(null), 6000); return () => clearTimeout(h); }, [t]);
  if (!t) return null;
  const inv = t.last.kind === 'invite';
  const open = () => { setT(null); go('mensagens/' + t.username); };
  return (
    <div class="dm-toast" role="status">
      <span class="dm-av"><Clawd color={t.look.color} acc={t.look.acc} mood="happy" fit="auto" /></span>
      <div class="grow">
        <b>{t.name || t.username}</b>
        <small>{inv ? 'te chamou para jogar' : preview(t.last)}</small>
      </div>
      {inv
        ? <button class="btn sm primary" onClick={() => { setT(null); void answerInvite(t.last, true); }}>Aceitar</button>
        : <button class="btn sm primary" onClick={open}>Responder</button>}
      {inv && <button class="btn sm" onClick={open}>Ver</button>}
      <button class="btn icon ghost sm" onClick={() => setT(null)} aria-label="Fechar">×</button>
    </div>
  );
}
```

CSS:
`.dm-toast { position: fixed; right: 16px; bottom: 16px; z-index: 60; display: flex; align-items: center; gap: 10px; max-width: min(420px, calc(100vw - 32px)); background: var(--card); border: 2px solid var(--clay); border-radius: 16px; padding: 10px 12px; box-shadow: 0 10px 30px rgba(0,0,0,.25); animation: dm-in .25s ease-out; } .dm-toast .grow { display: flex; flex-direction: column; min-width: 0; } .dm-toast small { color: var(--muted); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; } @keyframes dm-in { from { transform: translateY(20px); opacity: 0; } } @media (max-width: 860px) { .dm-toast { left: 12px; right: 12px; bottom: 76px; } }`

**Som:**
- Em `synth.ts`, acrescentar ao `SOUNDS`: `dm: { dur: 0.35, peak: 0.34, draw: (b, sr) => chip(b, sr, [{ t: 0, dur: 0.06, f: nt(81), wave: 'tri', amp: 0.7 }, { t: 0.08, dur: 0.16, f: nt(88), wave: 'tri', amp: 0.7, d: 0.12, r: 0.06 }]) },`, dentro do objeto (depois de `star`).
- Em `sound.ts`: `export function dmSound(quiet = false) { play('dm', SOUNDS, 1, quiet ? 0.35 : 1); }`.

**`Online.tsx`:**
- `leave()` passa a chamar `cancelInviteForRoom(code)` antes de `room.leave()`.
- Importar de `../social/inbox`. O `myPlayer` já foi movido para `src/online/me.ts` na Tarefa 4, então não há ciclo.

- [ ] Tipos, testes e build. Commit "Mensagens: aviso na hora, som e convite cancelado ao sair da sala".

---

### Tarefa 7: Botão no perfil e Ajustes

**`Ranking.tsx` (PlayerScreen):** em `.player-head`, depois do bloco `.grow`:
`{!p.me && cloudInfo().session && <a class="btn primary" href={'#/mensagens/' + p.username}><Px n="chat" /> Mensagem</a>}`
Importar `cloudInfo`, se não estiver importado.

**`Settings.tsx`:** na aba Conta, um card novo depois do card "Conta":

```tsx
{cloud.session && <DmSettings />}
```

```tsx path=src/ui/DmNotify.tsx
// Ajustes das mensagens + notificação no celular (só no APK).
import { useState } from 'preact/hooks';
import { useInbox, setOpen } from '../social/inbox';
import { dmDeviceRegister, dmDeviceForget } from '../social/dmApi';
import { toast } from './common';

const KEY = 'xadrez-clawd:dmkey';
const app = (): any => (window as any).XadrezApp;
export const isApk = () => typeof app()?.dmNotify === 'function';
const nativeOn = (): boolean => { try { return !!JSON.parse(app().dmNotifyState()).on; } catch { return false; } };

export async function enableDmNotify(): Promise<boolean> {
  if (!isApk()) return false;
  let key = localStorage.getItem(KEY);
  if (!key) { const b = crypto.getRandomValues(new Uint8Array(32)); key = [...b].map((x) => x.toString(16).padStart(2, '0')).join(''); localStorage.setItem(KEY, key); }
  try { await dmDeviceRegister(key); app().dmNotify(key); return true; }
  catch (e: any) { toast(e?.message || 'Não deu para ligar as notificações.'); return false; }
}
export async function disableDmNotify() {
  const key = localStorage.getItem(KEY);
  if (isApk()) app().dmNotifyOff();
  if (key) { localStorage.removeItem(KEY); await dmDeviceForget(key).catch(() => {}); }
}

export function useDmNotify(): [boolean, (on: boolean) => void] {
  const [on, setOn] = useState(() => isApk() && nativeOn());
  return [on, (v) => { void (v ? enableDmNotify() : disableDmNotify().then(() => true)).then((ok) => setOn(v && ok)); }];
}

/** Na tela de mensagens (só no APK, enquanto estiver desligado). */
export function DmNotifyNudge() {
  const [on, set] = useDmNotify();
  const [hide, setHide] = useState(() => localStorage.getItem('xadrez-clawd:dmnudge') === '1');
  if (!isApk() || on || hide) return null;
  return (
    <div class="dm-nudge">
      <small>Receber avisos de mensagem com o app fechado?</small>
      <button class="btn sm primary" onClick={() => set(true)}>Ativar</button>
      <button class="btn sm ghost" onClick={() => { localStorage.setItem('xadrez-clawd:dmnudge', '1'); setHide(true); }}>Não</button>
    </div>
  );
}

export function DmSettings() {
  const ib = useInbox();
  const [on, set] = useDmNotify();
  return (
    <div class="card">
      <h3>Mensagens</h3>
      <div class="settings-row">
        <div class="lbl"><b>Aceitar mensagens novas</b><small>desligado: só quem já te mandou mensagem consegue escrever</small></div>
        <input type="checkbox" class="toggle" checked={ib.me?.open !== false} disabled={!ib.me} onChange={(e) => setOpen((e.target as HTMLInputElement).checked).catch(() => toast('Não deu para salvar.'))} />
      </div>
      {isApk() && (
        <div class="settings-row">
          <div class="lbl"><b>Notificações no celular</b><small>avisa de mensagens e convites com o app fechado (confere a cada ~15 min)</small></div>
          <input type="checkbox" class="toggle" checked={on} onChange={(e) => set((e.target as HTMLInputElement).checked)} />
        </div>
      )}
    </div>
  );
}
```

**Toggles:** conferir como `Settings.tsx` desenha os interruptores (o padrão existente) e usar o mesmo componente no lugar de `<input class="toggle">`, se houver um.

CSS: `.dm-nudge { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 10px; padding: 8px 10px; border: 1px dashed var(--line); border-radius: 12px; } .dm-nudge small { flex: 1 1 100%; }`

**Ao sair da conta:**
- Em `AccountCard`, ou onde `signOut` é chamado, chamar `disableDmNotify()` antes de `signOut()`.
- Procurar com: `grep -n "signOut(" src -r`.

- [ ] Tipos, testes e build. Commit "Mensagens: botão no perfil e ajustes (aceitar novas, notificações)".

---

### Tarefa 8: Android, notificação com o app fechado

**Arquivo novo** `android/app/src/main/java/com/stewartzz/xadreztutor/DmJob.java`:

```java path=android/app/src/main/java/com/stewartzz/xadreztutor/DmJob.java
package com.stewartzz.xadreztutor;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;

/** A cada ~15 min (o mínimo do Android), pergunta ao servidor se chegou mensagem e mostra a notificação. */
public class DmJob extends JobService {
    static final int JOB_ID = 4201;
    static final String PREFS = "dm";
    static final String CHANNEL = "mensagens";
    static final String URL_POLL = "https://zgflmbtjekqzojewfvfm.supabase.co/rest/v1/rpc/dm_poll";
    static final String ANON = "sb_publishable_IQSsENFDaxSCT2IWoKs1vg_sRuP07fG";
    /** o app está na tela: o aviso aparece lá dentro */
    static volatile boolean foreground = false;

    static void schedule(Context c, String key) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString("key", key).apply();
        JobInfo job = new JobInfo.Builder(JOB_ID, new ComponentName(c, DmJob.class))
                .setPeriodic(15 * 60 * 1000L)
                .setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
                .setPersisted(true)
                .build();
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).schedule(job);
    }

    static void cancel(Context c) {
        c.getSharedPreferences(PREFS, MODE_PRIVATE).edit().remove("key").apply();
        ((JobScheduler) c.getSystemService(Context.JOB_SCHEDULER_SERVICE)).cancel(JOB_ID);
    }

    static boolean isOn(Context c) { return c.getSharedPreferences(PREFS, MODE_PRIVATE).getString("key", null) != null; }

    @Override
    public boolean onStartJob(final JobParameters params) {
        new Thread(() -> {
            try { check(); } catch (Exception ignored) { }
            jobFinished(params, false);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) { return true; }

    private void check() throws Exception {
        SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
        String key = sp.getString("key", null);
        if (key == null) return;
        HttpURLConnection con = (HttpURLConnection) new URL(URL_POLL).openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(15000);
        con.setRequestMethod("POST");
        con.setDoOutput(true);
        con.setRequestProperty("apikey", ANON);
        con.setRequestProperty("Content-Type", "application/json");
        try (OutputStream os = con.getOutputStream()) {
            os.write(new JSONObject().put("p_key", key).toString().getBytes(StandardCharsets.UTF_8));
        }
        if (con.getResponseCode() != 200) return;
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (InputStream in = con.getInputStream()) { byte[] b = new byte[4096]; int n; while ((n = in.read(b)) > 0) out.write(b, 0, n); }
        JSONObject r = new JSONObject(out.toString("UTF-8"));
        if (r.optBoolean("gone")) { cancel(this); return; }
        int n = r.optInt("n", 0);
        if (n <= 0 || foreground) return;
        String peer = r.optString("peer", "");
        String name = r.optString("name", "");
        String who = name.isEmpty() ? "@" + peer : name;
        String text = "invite".equals(r.optString("kind")) ? who + " te chamou pra jogar"
                : n == 1 ? who + " te mandou uma mensagem" : n + " mensagens novas (a última de " + who + ")";
        notifyUser(text, peer);
    }

    private void notifyUser(String text, String peer) {
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL, "Mensagens", NotificationManager.IMPORTANCE_DEFAULT));
        Intent open = new Intent(this, MainActivity.class)
                .putExtra("open", "#/mensagens/" + peer)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification nt = new Notification.Builder(this, CHANNEL)
                .setSmallIcon(android.R.drawable.stat_notify_chat)
                .setContentTitle("Xadrez Clawd")
                .setContentText(text)
                .setContentIntent(pi)
                .setAutoCancel(true)
                .build();
        nm.notify(7, nt);
    }
}
```

**`AndroidManifest.xml`:**
- Acrescentar `<uses-permission android:name="android.permission.POST_NOTIFICATIONS" />` e `<uses-permission android:name="android.permission.RECEIVE_BOOT_COMPLETED" />`.
- Dentro de `<application>`: `<service android:name=".DmJob" android:permission="android.permission.BIND_JOB_SERVICE" android:exported="false" />`.

**`MainActivity.java`:**
- **Bridge:**

```java
        @JavascriptInterface
        public void dmNotify(final String key) {
            runOnUiThread(() -> {
                DmJob.schedule(MainActivity.this, key);
                if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS") != PackageManager.PERMISSION_GRANTED)
                    requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 77);
            });
        }
        @JavascriptInterface
        public void dmNotifyOff() { DmJob.cancel(MainActivity.this); }
        @JavascriptInterface
        public String dmNotifyState() {
            boolean perm = Build.VERSION.SDK_INT < 33 || checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED;
            return "{\"on\":" + DmJob.isOn(MainActivity.this) + ",\"perm\":" + perm + "}";
        }
```

- **Ciclo de vida:** `onResume` com `DmJob.foreground = true` e `onPause` com `DmJob.foreground = false`. Se já existirem esses métodos, acrescentar a linha neles.
- **Abrir a conversa pela notificação:**
  - Helper `private String openHash(Intent i) { String h = i == null ? null : i.getStringExtra("open"); return h != null && h.startsWith("#/mensagens/") ? h : ""; }`.
  - O primeiro `loadUrl(START)` vira `loadUrl(START + openHash(getIntent()))`.
  - Acrescentar `@Override protected void onNewIntent(Intent i) { super.onNewIntent(i); String h = openHash(i); if (!h.isEmpty()) web.evaluateJavascript("location.hash=" + JSONObject.quote(h), null); }`. Usar o nome real do campo do WebView.

**`android/native-version`:** `2` → `3`.

- [ ] O CI compila o APK. Localmente não há SDK do Android, então revisar o Java com atenção (imports e nomes). Commit "APK: notificação de mensagens com o app fechado".

---

### Tarefa 9: Teste ponta a ponta (navegador, 2 contas)

1. Subir um broker local: `aedes` + `ws` em `/tmp/claude-0/s/552724429079/scratchpad/broker`, na porta 8888.
2. Subir o `vite preview` na porta 4317.
3. Playwright com 2 contextos, cada um com `localStorage['xadrez-tutor:broker']='ws://localhost:8888'` e uma sessão de conta de teste criada via `/auth/v1/signup`. A sessão é gravada em `localStorage['xadrez-clawd:auth']` no formato `Session` de `cloud.ts`.
4. Roteiro:
   - A abre `#/mensagens/<b>` e manda "oi".
   - B (em `#/`) vê o pop-up com "oi". B abre e responde; A vê "digitando…" antes da resposta.
   - B lê a conversa e A vê "visto".
   - A convida (sala criada), B aceita e os dois ficam na sala.
   - B bloqueia A, e A recebe o erro ao mandar.
5. Capturas no desktop e no celular, tema claro e escuro.
6. Apagar as contas de teste e os dados delas (as mensagens caem junto, por `on delete cascade`).

- [ ] Commit das correções que aparecerem.

### Tarefa 10: README, push e CI

- [ ] Linha no README: "**Mensagens** | Converse com qualquer jogador com conta pelo @usuário, convide para jogar (cria a sala e o amigo aceita), veja 'digitando…' e 'visto'. Avisos na hora com o jogo aberto e, no Android, notificação com o app fechado (a cada ~15 min). Dá para bloquear e desligar mensagens novas."
- [ ] Push para `main`, esperar o CI (site, Pages e APK) e conferir que passou.

// Supabase Edge Function "recover": "Esqueci a senha" com o código de recuperação.
// O jogo manda usuário + código + senha nova. Aqui: freia tentativas (5 por hora por usuário),
// confere o código (só o hash bcrypt fica no banco), troca a senha e devolve um código NOVO
// (o antigo deixa de valer, porque acabou de ser usado).
//
// Deploy: supabase functions deploy recover --no-verify-jwt

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SERVICE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const TRIES_PER_HOUR = 5;

const CORS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, 'Content-Type': 'application/json' } });
const svc = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, 'Content-Type': 'application/json' };

async function rpc(name: string, args: Record<string, unknown>) {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, { method: 'POST', headers: svc, body: JSON.stringify(args) });
  if (!r.ok) throw new Error(`${name}: ${r.status}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

const ALPHA = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
function newCode() {
  const b = crypto.getRandomValues(new Uint8Array(12));
  return [...b].map((x) => ALPHA[x % ALPHA.length]).join('');
}
const clean = (c: string) => String(c || '').toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/^CLAWD/, '');

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: CORS });
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405);
  let body: any;
  try { body = await req.json(); } catch { return json({ error: 'Pedido inválido.' }, 400); }
  const uname = String(body?.username || '').trim().toLowerCase();
  const code = clean(body?.code);
  const password = String(body?.password || '');
  if (!/^[a-z0-9._]{3,20}$/.test(uname)) return json({ error: 'Nome de usuário inválido.' }, 400);
  if (code.length !== 12) return json({ error: 'O código tem 12 letras e números (ex.: CLAWD-7KQ2-M9XA-4HPR).' }, 400);
  if (password.length < 6 || password.length > 72) return json({ error: 'A senha nova precisa de pelo menos 6 caracteres.' }, 400);
  try {
    const n = await rpc('recovery_try', { uname });
    if (n > TRIES_PER_HOUR) return json({ error: 'Muitas tentativas. Espere uma hora e tente de novo.' }, 429);
    const uid = await rpc('recover_check', { uname, code });
    if (!uid) return json({ error: 'Usuário ou código errados.' }, 400);
    const r = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${uid}`, { method: 'PUT', headers: svc, body: JSON.stringify({ password }) });
    if (!r.ok) return json({ error: 'Não deu para trocar a senha agora. Tente de novo.' }, 500);
    const fresh = newCode();
    await rpc('recovery_for', { uid, code: fresh });
    return json({ ok: true, code: fresh });
  } catch {
    return json({ error: 'O servidor não respondeu. Tente de novo.' }, 500);
  }
});

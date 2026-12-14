// Pergunta escrita ao tutor com IA (função "tutor" no Supabase).
import { SUPABASE_URL, SUPABASE_KEY, accessToken, cloudInfo } from './cloud';
import { getState } from '../store';
import { plainFacts } from '../tutor/facts';

export interface QA { q: string; a: string }

export async function askTutor(question: string, facts: string, history: QA[]): Promise<{ answer: string; left?: number }> {
  if (!cloudInfo().session) throw new Error('Entre na sua conta (em Ajustes) para conversar com o tutor.');
  const s = getState().settings;
  let r: Response;
  try {
    r = await fetch(`${SUPABASE_URL}/functions/v1/tutor`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ question, facts: plainFacts(facts).slice(0, 14000), persona: s.persona, swears: s.swears !== false, heavy: s.swears !== false && !!s.heavySwears, history: history.slice(-6) }),
    });
  } catch { throw new Error('Sem internet: o tutor com IA precisa de conexão.'); }
  const b = await r.json().catch(() => ({}));
  if (!r.ok || !b.answer) throw new Error(b.error || 'O tutor não conseguiu responder agora.');
  return b;
}

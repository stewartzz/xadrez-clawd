# Chat fora da partida: mensagens, convite para jogar e notificações

Aprovado em 2026-12-18. Decisões do dono do jogo:

- **Notificação:** dentro do jogo na hora e, no Android, também com o app fechado (verificação a cada ~15 min, sem Firebase).
- **Quem pode mandar:** qualquer jogador com conta, pelo @usuário. Não há pedido de amizade.
- **Entra na versão 1:** o indicador "digitando…".
- **Fica fora da versão 1:** grupos, foto, áudio e apagar mensagens.

## Requisitos

1. Só quem tem conta (login do jogo) usa o chat. Quem não tem conta vê um convite para criar uma.
2. Mensagem de texto livre, com até 300 caracteres.
3. Convite para jogar: cria uma sala online e manda um cartão com **Aceitar** e **Agora não**. O convite vence em 10 minutos ou quando quem convidou cancela.
4. Indicadores:
   - **Lida:** marca "visto".
   - **Digitando…:** aparece na conversa aberta e na lista de conversas.
   - **Não lidas:** bolinha com o número no menu.
5. Aviso com o jogo aberto: um pop-up no canto com Responder, Aceitar ou Fechar, e um som curto. Durante uma partida, só a bolinha e um som baixo.
6. Aviso com o app fechado (Android): uma notificação do sistema; tocar nela abre a conversa.
7. Proteções:
   - **Bloquear:** nos dois sentidos, ninguém manda nada a ninguém.
   - **"Aceitar mensagens novas":** quando desligado, só quem já tem conversa com você consegue escrever.
   - **Limite de envio:** 20 mensagens por minuto.
   - **Perfil escondido:** não aparece na busca.

## Arquitetura

O caminho de cada mensagem:

1. O app envia a mensagem pela função `dm_send` no Supabase, que a guarda.
2. O app manda um "toque" MQTT para a caixa do destinatário.
3. O destinatário recebe o toque e busca a novidade em `dm_threads` ou `dm_history`.

O caminho do aviso com o app fechado:

1. A cada 15 minutos, o Android chama `dm_poll` com a chave do aparelho.
2. Se houver novidade, mostra a notificação do sistema.

- **Supabase guarda e decide:**
  - Todas as regras ficam em funções `security definer`: bloqueio, limite de envio, "aceitar novas", perfil escondido e vencimento do convite.
  - As tabelas não são lidas direto pelo cliente; tudo passa por funções.
- **MQTT só acorda:**
  - Usa os mesmos brokers públicos das salas online.
  - O tópico é `xadrezclawd/v1/dm/<inbox>`, onde `inbox` é um id aleatório de 16 caracteres guardado no perfil. Ele não é derivado do `user_id` e só aparece para quem conversa com a pessoa.
  - O conteúdo do toque nunca carrega texto de mensagem. Os tipos são `{k:'new'}` e `{k:'typing', from:'<username>'}`.
  - Um toque falso só causa uma busca a mais. Um "digitando" falso só é aceito se `from` for alguém da lista de conversas.
- **Plano B:** com o jogo aberto, uma busca a cada 30 s e outra ao voltar ao app (visibilitychange). Isso cobre o caso de o broker cair.

### Banco (supabase/schema.sql)

**`profiles`** ganha duas colunas:
- `inbox text unique`: gerado por `dm_inbox()` na primeira vez.
- `dm_open boolean default true`.

**Tabela `dm_messages`:**

| Coluna | Tipo | Regra |
|---|---|---|
| `id` | bigint identity | chave |
| `sender` | uuid | — |
| `recipient` | uuid | — |
| `kind` | text | `'text'` ou `'invite'` |
| `body` | text | até 300 caracteres |
| `invite` | jsonb | `{code, tc}` |
| `state` | text | `'pending'`, `'accepted'`, `'declined'` ou `'canceled'`; só para convites |
| `created_at` | timestamptz | — |
| `read_at` | timestamptz | — |

Índices: `(recipient, created_at)` e `(sender, created_at)`.

**Tabela `dm_blocks`:** colunas `user_id` e `blocked`, com chave composta.

**Tabela `dm_devices`:**
- Colunas: `key_hash text pk`, `user_id`, `last_check timestamptz`.
- Guarda o hash sha256 de uma chave aleatória do aparelho.
- Tem RLS ativo e nenhuma policy: só as funções tocam nela.

**Funções** (todas como `authenticated`, exceto `dm_poll`):

| Função | O que faz |
|---|---|
| `dm_inbox() → text` | devolve (e cria, se faltar) o seu `inbox` |
| `dm_threads() → jsonb` | uma linha por pessoa: `username`, `name`, `look`, `inbox`, última mensagem, não lidas e se está bloqueado |
| `dm_history(peer text, before bigint, lim int default 50) → jsonb` | a conversa, da mais nova para a mais velha |
| `dm_send(peer text, kind text, body text, invite jsonb) → jsonb` | aplica todas as regras e devolve a mensagem criada e o `inbox` do destinatário |
| `dm_read(peer text)` | marca como lidas as mensagens recebidas dessa pessoa |
| `dm_answer(id bigint, accept boolean)` | só o destinatário, só convite pendente com menos de 10 min |
| `dm_cancel(id bigint)` | só quem convidou |
| `dm_block(peer text, on boolean)` | bloqueia ou desbloqueia |
| `dm_find(q text) → jsonb` | busca por @usuário (prefixo), sem perfis escondidos e sem você mesmo; até 8 resultados |
| `dm_set_open(on boolean)` | liga ou desliga "aceitar mensagens novas" |
| `dm_device_register(key text)` e `dm_device_forget(key text)` | registra ou esquece a chave do aparelho |
| `dm_poll(key text) → jsonb` | callable por `anon`; ver abaixo |

`dm_send` recusa com um erro legível, em português, nestes casos:
- conta inexistente;
- mandar para si mesmo;
- bloqueio em qualquer sentido;
- `dm_open = false` sem conversa anterior;
- mais de 20 envios no último minuto;
- texto vazio ou longo demais.

`dm_poll(key)` funciona assim:
- Acha o aparelho pelo hash da chave.
- Devolve `{n, from, kind, peer}`: o total de mensagens não lidas recebidas depois de `last_check`, de remetentes não bloqueados, mais os dados da mais recente.
- Atualiza `last_check`.

Os convites vencidos são calculados na leitura: um convite `pending` com mais de 10 minutos aparece como `expired`.

### Cliente web

- **`src/social/dm.ts`** (lógica pura, testável):
  - os tipos;
  - o merge de conversas recebidas com as locais;
  - o estado do convite (`pending`, `accepted`, `declined`, `canceled` ou `expired`, conforme o horário);
  - o relógio do "digitando" (5 s sem toque apaga);
  - a contagem de não lidas.
- **`src/social/inbox.ts`** (serviço):
  - conecta ao MQTT no próprio tópico quando há sessão;
  - faz a busca de 30 s e a busca no visibilitychange;
  - guarda o estado num store pequeno (`useInbox()`) e emite eventos `dm:new` para o pop-up;
  - `sendText`, `sendInvite`, `typing()` (no máximo 1 toque a cada 3 s), `markRead` e `block`.
- **Rotas:** `#/mensagens` (lista) e `#/mensagens/<username>` (conversa).
  - No desktop, as duas colunas aparecem juntas; no celular, uma tela de cada vez.
- **Tela `src/screens/Messages.tsx`:**
  - **Lista:** campo "@usuário" com sugestões de `dm_find`, e conversas com o Clawd da pessoa, a última linha, a hora, a bolinha de não lidas e o "digitando…".
  - **Conversa:**
    - balões no estilo do chat online e "visto" na última mensagem sua;
    - campo de texto com contador e botão Enviar;
    - botão **Convidar**: escolhe o tempo, cria a sala como anfitrião e manda o convite;
    - menu com Bloquear ou Desbloquear e Ver perfil.
  - **Cartão de convite:** Aceitar ou Agora não, para quem recebe; Cancelar, para quem enviou; o estado final, quando houver.
  - Aceitar chama `dm_answer` e abre a sala `#/online/<code>`.
- **Menu:**
  - item "Mensagens" no menu lateral, com bolinha;
  - aba "Chat" na barra de baixo do celular, com bolinha;
  - botão "Mensagem" no perfil do jogador (Ranking).
- **`DmToast`:**
  - fica no `app.tsx` e mostra a mensagem nova se a conversa dela não estiver aberta;
  - fora da partida, mostra o pop-up com som; numa partida, só um som baixo e a bolinha;
  - some em 6 s;
  - para convite, mostra Aceitar e Ver.
- **Ajustes → Conta:**
  - "Aceitar mensagens novas";
  - "Notificações no celular", que só aparece no APK e liga ou desliga a verificação de 15 min.

### Android (APK)

- **`DmJob`** (JobScheduler, sem dependências novas):
  - roda periodicamente, a cada 15 min, com rede;
  - lê a chave guardada nas SharedPreferences e faz um POST em `.../rest/v1/rpc/dm_poll` com a chave anon do app;
  - se vier `n > 0` e o app não estiver em primeiro plano, mostra a notificação no canal "Mensagens": "@fulano te mandou uma mensagem", "@fulano te chamou pra jogar" ou "N mensagens novas";
  - tocar na notificação abre a `MainActivity` com o extra `open=#/mensagens/<peer>`.
- **Bridge:**
  - `dmNotify(key)`: guarda a chave, agenda o job e, no Android 13+, pede a permissão POST_NOTIFICATIONS;
  - `dmNotifyOff()`: apaga a chave e cancela o job;
  - `dmNotifyState()`: diz se está ligado e se a permissão foi dada.
- **Ao sair da conta:** o web chama `dm_device_forget` e `dmNotifyOff`.
- **Versão:** sobe `android/native-version`. O APK novo é obrigatório para a notificação com o app fechado; o resto chega pela atualização automática.

## Erros e casos de borda

- **Sem conta:** a tela mostra "Entre ou crie uma conta para conversar", com um botão para Ajustes → Conta.
- **Sem rede:** a mensagem fica com "não enviada · tentar de novo"; nada se perde em silêncio.
- **Recusas de `dm_send`:** viram um toast com o motivo, por exemplo "Essa pessoa não aceita mensagens novas".
- **Convite aceito depois de vencido:** `dm_answer` recusa e o cartão mostra "expirou".
- **Sala do convite:** o anfitrião fica esperando na sala. Se ele sair, cancela o convite (`dm_cancel`).
- **Duas abas ou dois aparelhos:** a busca reconcilia por `id`; não há duplicatas.

## Testes

- **Unitários (`tests/dm.test.ts`):**
  - merge de conversas;
  - estado do convite (vencimento);
  - relógio do "digitando";
  - contagem de não lidas;
  - filtro do toque (`from` desconhecido é ignorado).
- **SQL e ponta a ponta:**
  - duas contas de teste `teste_*@xadrez-clawd.invalid` no navegador (Playwright): mandar, ler, "visto", "digitando…", convite aceito e recusado, bloqueio, limite de 20 por minuto e `dm_open`;
  - as contas e os dados são apagados no final.
- **Android:** o CI compila o APK. O job e a notificação são conferidos pelo dono do jogo no celular.

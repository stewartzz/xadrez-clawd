# ♟️ Xadrez com o Clawd

Um jogo completo para **aprender xadrez do zero até o nível de clube**, com o Clawd (o mascote do Claude) como tutor.
Sem anúncios, funciona offline, e tem **modo online** para jogar com os amigos. Roda no navegador do PC (GitHub Pages, instalável como app) e no Android (APK).

![Início](docs/inicio.png)

## O que tem

| | |
|---|---|
| **21 bots com Elo** | De Pipoca (250) a Ômega (3100), passando por Bispo, Torre, Dama… Cada um tem personalidade, estilo e uma dica de como vencê-lo. Os bots fracos erram como gente (lances ruins de verdade, não só “mais lentos”); acima de 2200 é o Stockfish limitado por Elo. |
| **Modo online** | Crie uma sala e mande o link (ou o código de 6 letras): jogue contra amigos do APK, do PC ou do navegador do celular. Relógio com incremento, proposta de empate, desistência, revanche (com troca de cores), chat de texto e **chat de voz** (cada um liga a própria voz; tem mudo e volume do adversário), reações rápidas. Toda sala aparece na lista *Salas* para qualquer um (a não ser que você marque *Sala privada*); com dois jogando, quem chega entra para assistir. No fim de cada partida o dono da sala escolhe quem joga a próxima: ele mesmo, quem jogou ou quem estava assistindo. Se o app fechar, a partida continua de onde parou, e com login dá para voltar para a mesma partida em outro aparelho (do PC para o celular, por exemplo). As partidas vão para o histórico, prontas para análise. |
| **Personalidades do Clawd** | Escolha o tutor em *Ajustes*: Gentil, Bravo (dá bronca e xinga; quanto pior o lance, pior o xingamento, com palavrão desligável e um modo *xingamento pesado* +18, desligado por padrão), Lorde (de monóculo e bigode), Animado, Zen ou Sarcástico, cada um com sua cor, seu rosto e dezenas de falas. Monte uma skin e salve uma para cada personalidade: os 24 acessórios clássicos são livres, e a **coleção nova de 57 skins** (rei, ninja, fantasma, astronauta, pizza, sapo, capuz, bandeira do Brasil e muito mais) é conquistada **jogando**: resolvendo puzzles, fazendo sequências e recordes na corrida, vencendo bots (cada bot da escada libera uma) e ganhando partidas online. Cada skin tem raridade (comum, rara, épica, lendária) e mostra o que falta para ganhar; quando você conquista uma, aparece um aviso com ela (`src/data/unlocks.ts`). O que você já tinha jogado antes da coleção também conta. As mesmas skins valem para o seu Clawd no modo online. No PC, um segundo Clawd, de microfone, narra os lances do bot e o tutor fica só com as dicas. |
| **Tutor ao vivo** | No modo *Treino com tutor*, o Clawd avisa **antes** de você fazer uma capivarada (“esse lance perde o cavalo, quer voltar?”), narra os lances do bot (por extenso: “dama captura o peão em h6”), aponta ameaças, dá dicas em 2 níveis e comenta a abertura. As falas ficam num registro, então a resposta do bot não apaga o comentário sobre o seu lance. |
| **Análise da partida** | Precisão (fórmula do Lichess), classificação de cada lance (Brilhante, Ótimo, Melhor… Imprecisão, Erro, Capivarada), gráfico da avaliação e explicação em português de **por que** o lance foi ruim (peça pendurada, garfo, cravada, mate permitido…). Dá para **tentar de novo** cada erro. *Brilhante* (!!) só vale para o melhor lance que é um **sacrifício de verdade** (entrega pelo menos uma peça menor ou a qualidade; trocas não contam), sem já estar ganhando de qualquer jeito; *Ótimo* (!) é o único lance bom, sem contar recapturas. O contador mostra o lance na notação (ex.: `32… h4`) e a posição em meios-lances (`64/73`). *Abrir no tabuleiro de análise* leva a conversa com o tutor junto e tem o botão **← Voltar à revisão**, que volta ao mesmo lance. |
| **Puzzles** | Banco aberto do Lichess, com rating próprio (Glicko), treino por tema (garfo, cravada, mate em 2…), *Corrida* de 3 minutos e **Meus erros**: as posições onde você errou nas suas partidas voltam em repetição espaçada. Nos puzzles e em *Meus erros* o Clawd fala com a personalidade escolhida e tem o *Perguntar ao tutor* (IA), que dá só uma pista enquanto você ainda está resolvendo. |
| **Trilha de 43 aulas** | Movimento das peças (com estrelas para coletar), como ler os lances (Cf3, Dxh6, O-O…), regras (roque, en passant, empates), mates básicos contra o motor, táticas, aberturas (Italiana, Londres, Siciliana, Caro-Kann…), finais (oposição, Lucena, Philidor) e estratégia. Todas as posições e soluções são validadas com o Stockfish. |
| **Tabuleiro de análise** | Mova as peças livremente com o Stockfish 18 mostrando as 3 melhores linhas; cole FEN ou PGN (de qualquer site) e o Clawd comenta cada lance. |
| **Setas e peças vivas** | Desenhe setas e círculos no tabuleiro como nos sites de xadrez: **botão direito** arrastando (Shift = verde, Ctrl = vermelha, Alt = azul; sem tecla, a cor de *Ajustes → Tabuleiro*); clique esquerdo apaga. No celular, ligue o botão **Setas** e arraste o dedo. A peça arrastada fica pendurada e balança, e a capturada some aos poucos quando a outra chega. |
| **Ranking e perfis** | Em *Ranking* (ou *Progresso → Ranking*): três listas — **Elo online**, **Elo contra os bots** e **puzzles**. Cada jogador tem um perfil público com os três números, vitórias/empates/derrotas, as últimas partidas online valendo Elo e as **partidas que ele escolheu publicar** (botão 🌐 *Publicar* na partida; qualquer um abre e analisa). O **Elo online** começa em 1200, só vale entre duas contas e é calculado no servidor: os dois aparelhos avisam o começo e o resultado; se só um avisar, vale depois de 10 minutos sem o outro contestar (fechar o app não foge da derrota) e resultados diferentes não contam. Dá para sair do ranking no próprio perfil. O botão **Partidas publicadas** abre um mural com as partidas que todo mundo publicou (as mais novas primeiro). |
| **Moedas e lojinha** | Jogar dá moedas: vitória contra bot (de 7 a 36, mais para bots mais fortes; empate vale metade), puzzle resolvido sem dica (3), estrela nas aulas (5), partida online (12 a vitória, 5 o empate) e o recorde da corrida (2 por ponto), além de 100 de boas-vindas. Quem já jogava antes começa com o saldo do que fez. Na **Lojinha** dá para comprar 13 skins novas desenhadas à mão, 6 tabuleiros (do Menta ao Neon), 4 pacotes de som das peças (8-bit, Bolhas, Pedra, Cristal), 5 sons de xeque e xeque-mate (Tambor, Sino, Sirene 8-bit, Espada, Fanfarra), 18 das skins clássicas (ficam de graça: sem acessório, brotinho, laço, boné, óculos e faixa; quem já usava uma continua com ela), 4 comemorações do Clawd quando você vence (Pulinhos, Dancinha, Torcida, Festa: o Clawd levanta os braços, bate o pé e pula, em poses de pixel art) e 4 efeitos de vitória (Corações, Estrelas, Fogos, Chuva de moedas). As compras ficam na conta e valem em todos os aparelhos. |
| **Jornada** | Um mapa-mundo em pixel art (8-bit): quatro ilhas ligadas por estradas e pontes, e o seu Clawd (com a sua skin) anda pela estrada até onde você tocar; perto de uma fase aparece o cartão para entrar. As ilhas ainda trancadas ficam cobertas de nuvens. Tem também a visão em lista. São 4 capítulos (Vila dos Peões, Floresta Tática, Castelo e Torre dos Mestres) e 24 fases contra os bots, cada capítulo terminando num chefão. Cada fase tem uma regrinha: bot sem rainha, só cavalos e peões, corrida para coroar um peão, aguentar N lances contra duas rainhas, peças do bot na neblina (quase invisíveis), relógio relâmpago, partida sem rainhas. Cada fase dá até 3 estrelas (cumprir o objetivo; vencer em poucos lances ou não ficar com menos material; jogar sem dica e sem voltar lance), e cada estrela nova vira moedas, com bônus ao fechar um capítulo. A fase seguinte libera quando você vence a anterior; as estrelas valem em todos os aparelhos. As partidas da Jornada não mudam o Elo nem as estatísticas do bot. |
| **Animações do Clawd** | Todas desenhadas pixel a pixel no próprio Clawd: pisca o olho sempre; dorme (z Z) quando o jogador some por 1 minuto na vez dele ou cai da sala online; pensa (três pontinhos) enquanto o tutor responde sua pergunta; o tutor vibra com ✓ num lance ótimo ou puzzle resolvido, leva um susto com "!" num erro e questiona com "?" num lance impreciso (cada personalidade tem as suas: o Zen não se abala com erro, o Lorde só questiona...); anda no mapa da Jornada. Na lojinha: as comemorações Pula-pula (com confete) e Batidão (fone de ouvido) e a nova categoria Saudação, com o Aceno no começo da partida. |
| **Progresso** | Elo com gráfico, atividade por dia, resultado contra cada bot, trajetória Peão → Cavalo → Bispo → Torre → Dama → Rei. Com conta, sincroniza sozinho; sem conta, dá para exportar/importar um arquivo. |
| **Conta e progresso na nuvem** | Na primeira vez que abre o app (site ou APK), o Clawd pede para **criar conta ou entrar**; depois vêm o nick (com a cor e o acessório do seu Clawd) e o nível. Quem entra numa conta que já existe pula direto para o jogo, com tudo de volta. Também dá para fazer isso depois em *Ajustes → Conta*: crie uma conta só com **nome de usuário e senha** (sem e-mail; ao criar, o jogo mostra um **código de recuperação** para guardar, e com ele *Entrar → Esqueci a senha* cria uma senha nova; a senha também pode ser trocada em *Ajustes → Conta*) e o progresso (Elo, partidas, aulas, puzzles, skins) fica igual no PC e no celular. Jogou nos dois sem internet? Ao sincronizar, o jogo junta tudo, sem perder partidas. Sem conta (*Agora não: jogar sem conta*), tudo continua funcionando só no aparelho. |
| **Pergunte ao tutor (IA)** | Em partidas de treino, na análise e nas aulas, o botão *💬 Perguntar ao tutor* abre um chat: escreva qualquer dúvida (“dava pra dar mate mais rápido?”, “por que esse lance é ruim?”) e o Clawd responde com a personalidade escolhida. O jogo manda junto os fatos da posição e da partida calculados pelo Stockfish (lances legais, peças atacadas, mates perdidos), para a IA explicar sem inventar. Precisa de conta; não aparece em partidas valendo Elo antes do fim. |
| **Sons** | Todos sintetizados no próprio jogo, sem arquivos (`src/ui/synth.ts`): as peças soam como madeira (seu lance e o do adversário com sons diferentes, captura, roque) e o resto é **8-bit, no estilo dos jogos 2D** (onda quadrada, triângulo e ruído): xeque, promoção, lance ilegal, início e fim de partida, vitória, derrota, empate, aviso de pouco tempo (10 s), acerto e erro nos puzzles e um tique curtinho para mensagem nova. O tutor também tem **voz**: um resmungo curto, como os aldeões dos jogos, no começo de cada fala (cada personalidade com os seus: o "hm-hm!" do Gentil, o "ommm" do Zen, o "a-hem" e o "ohoho" do Lorde, o "hmph!" e o "argh!" do Bravo, o "pff" e o "tsc-tsc" do Sarcástico…, escolhidos pelo humor da fala) e um tique baixinho enquanto o balão é escrito (`src/ui/voices.ts`). Em *Ajustes → Sons* dá para ouvir cada um, ajustar o volume geral, o **volume da voz** e o **volume da digitação**, e desligar a voz do tutor. |
| **Ajustes organizados** | Em abas: *Tutor* (personalidade e skins), *Tabuleiro* (tema, cores, coordenadas, animação, promoção, notação), *Leitura* (os balões: lances por extenso, velocidade, letra e tamanho), *Sons* e *Conta* (conta, atualizações, cópia de segurança). |
| **Atualização dentro do app** | O APK se atualiza sozinho: ao abrir, confere a lista de arquivos do site (`version.json`, com o hash de cada arquivo) e baixa só o que mudou; a versão nova entra quando o app reabre (ou na hora, em *Usar agora*). O progresso não se perde. Quando a parte Android muda (`android/native-version`), o jogo avisa e o botão *Atualizar o app* baixa o APK novo e abre o instalador do Android (a pessoa confirma; na primeira vez o Android pede para liberar "instalar apps desta fonte"). |
| **Histórico de partidas** | Em *Progresso*, cada partida tem os botões **salvar para sempre** e **apagar**. As que não estão salvas vão sozinhas para a lixeira depois de **30 dias** (a lista mostra quantos dias faltam), e dá para apagar de uma vez todas as não salvas. Com conta, apagar vale em todos os aparelhos (a sincronização lembra das apagadas e não traz de volta). O Elo e o gráfico não mudam. |
| **Menu recolhível** | No PC, o botão **«** no pé do menu deixa só os ícones e o tabuleiro ganha a largura (bom para monitor de resolução baixa); **»** abre de novo. A escolha fica salva. |
| **Leitura fácil** | Em *Ajustes*, troque a letra dos balões do tutor e do narrador de *Pixel* para *Normal* (com mais contraste) e aumente o texto para *Grande* ou *Enorme* (vale também para o chat e as respostas do tutor com IA). |
| **Modo escuro** | Botão 🌙/☀️ na barra lateral (no celular, no topo da tela inicial). Em **Ajustes → Tema** há também *Auto*, que segue o tema do sistema, inclusive no APK. |

| Partida com tutor | Análise |
|---|---|
| ![Partida](docs/partida.png) | ![Análise](docs/analise.png) |

## Como jogar

- **PC (navegador):** abra o site do GitHub Pages do repositório (Settings → Pages mostra o endereço, normalmente `https://stewartzz.github.io/xadrez-clawd/`). No Chrome/Edge, clique em *Instalar* na barra de endereço para ter o app numa janela própria, funcionando offline.
- **Android:** baixe o `XadrezClawd.apk` em **Releases** (a versão mais nova fica em `/releases/latest`) e instale (permita “instalar de fontes desconhecidas”). Versões novas instalam por cima sem perder o progresso.
- **Online:** *Jogar → Online com amigos → Criar sala* e mande o convite. Quem recebe o link abre direto no navegador (não precisa instalar nada); no APK, é só digitar o código em *Entrar numa sala*.

### Ativar o GitHub Pages (uma vez)

Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**. Depois disso, cada push na `main` publica o site e o APK.
Observação: o Pages grátis só funciona em repositório **público**; enquanto o repositório for privado, o workflow pula o job “pages” e continua gerando o APK.

### A chave do APK

O APK é assinado sempre com a mesma chave, para cada versão nova instalar por cima da anterior. O workflow usa o Secret `APK_KEYSTORE_B64` (o arquivo `.keystore` em base64; senha opcional em `APK_KEYSTORE_PASS`) e, se ele não existir, o arquivo `android/xadrez.keystore`.

## Desenvolvimento

```bash
npm ci
npm run dev        # servidor local
npm test           # testes do tutor (táticas, classificação)
npm run validate   # valida todas as aulas e aberturas com o Stockfish
npm run build      # gera dist/ (o mesmo conteúdo vai para o Pages e para o APK)
```

Puzzles do Lichess localmente (opcional; o arquivo é grande):
`curl -L https://database.lichess.org/lichess_db_puzzle.csv.zst | zstdcat | node scripts/lichess-puzzles.mjs public/puzzles.json`

APK local (precisa do Android SDK): `npm run build && gradle -p android :app:assembleRelease`.

**Tecnologia:** Vite + Preact + TypeScript, chess.js para as regras, Stockfish 18 (WebAssembly, num Web Worker) para os bots, a análise e o tutor. O APK é uma WebView que serve o mesmo build de dentro do aplicativo (só o modo online usa a internet).

### Como o modo online funciona (sem servidor próprio)

O site é estático, então as salas passam por brokers **MQTT públicos e gratuitos** (HiveMQ, EMQX e Mosquitto, via WebSocket seguro); a primeira letra do código diz em qual deles a sala está. Cada jogador publica o próprio estado como mensagem *retida* (`xadrezclawd/v1/r/<código>/s/<id>`: lances, tempo restante, propostas) e a partida é a junção dos dois estados, validada lance a lance com o chess.js. Por isso dá para fechar o app e voltar: o broker guarda tudo. Ritmos (online e contra os bots): *só o tempo* (3, 5, 10, 15 ou 30 min: o tempo só diminui) ou *com acréscimo* (3+2, 5+3, 10+5, 15+10: "10+5" são 10 minutos e +5 segundos a cada lance seu); o seletor explica o ritmo escolhido. O relógio de cada lado é contado no aparelho de quem joga; se alguém some com o relógio correndo, o outro reivindica a vitória no tempo. O cliente MQTT 3.1.1 é próprio e pequeno (`src/online/mqtt.ts`), e a lógica da sala está em `src/online/room.ts` (com testes em `tests/online.test.ts`).
Os dois lugares da partida ficam no registro da sala (`.../m`, escrito só pelo dono): quando o dono troca quem joga, a partida seguinte começa do zero com os novos jogadores e quem saiu passa a assistir. Quem está logado leva na sala uma marca da conta (um resumo do id, não o id): ao abrir a mesma sala em outro aparelho com a mesma conta, o app reconhece a marca e assume o lugar e os lances que já eram seus, em vez de entrar como espectador.
Como os brokers são públicos, não mande nada sensível pelo chat da sala.

O **chat de voz** é WebRTC: o áudio vai direto de um aparelho ao outro (criptografado), e só a combinação da conexão (oferta, resposta e endereços de rede) passa pelo broker, no tópico `.../v` da sala (`src/online/voice.ts`). Para achar o caminho entre as redes o app usa servidores STUN públicos; não há servidor TURN, então em algumas redes muito fechadas (alguns 4G e redes corporativas) a voz pode não conectar, e o app avisa. No APK, o microfone só é pedido quando você toca em *Ligar voz*.

### Conta, sincronização e tutor com IA (Supabase)

O site continua estático; a parte com servidor é um projeto **Supabase** (plano grátis):

- `supabase/schema.sql`: a tabela `saves` (um JSON por conta, protegido por RLS: cada um só lê e grava o seu) e o limite diário de perguntas à IA. O login é por nome de usuário: o app usa `nome@xadrez-clawd.invalid` como e-mail (domínio que não existe), então ninguém precisa informar e-mail.
- `src/sync/`: login, sincronização com controle de revisão (dois aparelhos salvando ao mesmo tempo não se apagam) e a junção dos saves (`merge.ts`, com testes).
- `supabase/functions/tutor/`: a função que conversa com a API da Anthropic. A chave **fica só no servidor**: em *Supabase → Edge Functions → Secrets*, crie `ANTHROPIC_API_KEY`. Cada conta pode fazer 40 perguntas por dia, com um teto geral de 500 por dia (`ai_take`), para a conta da API não estourar. Os fatos que vão junto com a pergunta são montados em `src/tutor/facts.ts`.

Para usar outro projeto Supabase, troque `SUPABASE_URL` e `SUPABASE_KEY` (a chave *publishable*, que é pública) em `src/sync/cloud.ts`, rode o `schema.sql` e publique a função (`supabase functions deploy tutor --no-verify-jwt`).

## Créditos e licenças

- [Stockfish 18](https://stockfishchess.org/) — GPLv3 (via o pacote `stockfish` do npm, por Nathan Rugg e colaboradores). Se você distribuir o app publicamente, o código-fonte também precisa ficar disponível sob a GPL.
- Peças **cburnett** (Colin M.L. Burnett) — CC BY-SA 3.0, recoloridas nas cores do Claude.
- Puzzles: [banco aberto do Lichess](https://database.lichess.org/#puzzles) — CC0.
- Fontes: Source Serif 4, Hanken Grotesk, JetBrains Mono, Pixelify Sans, Silkscreen — SIL Open Font License.
- Clawd e a identidade visual são inspirados no Claude, da Anthropic.

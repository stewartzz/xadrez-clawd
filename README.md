# ♟️ Xadrez com o Clawd

Um jogo completo para **aprender xadrez do zero até o nível de clube**, com o Clawd (o mascote do Claude) como tutor.
Sem anúncios, sem conta, funciona offline. Roda no navegador do PC (GitHub Pages, instalável como app) e no Android (APK).

![Início](docs/inicio.png)

## O que tem

| | |
|---|---|
| **21 bots com Elo** | De Pipoca (250) a Ômega (3100), passando por Bispo, Torre, Dama… Cada um tem personalidade, estilo e uma dica de como vencê-lo. Os bots fracos erram como gente (lances ruins de verdade, não só “mais lentos”); acima de 2200 é o Stockfish limitado por Elo. |
| **Tutor ao vivo** | No modo *Treino com tutor*, o Clawd avisa **antes** de você fazer uma capivarada (“esse lance perde o cavalo, quer voltar?”), narra os lances do bot, aponta ameaças, dá dicas em 2 níveis e comenta a abertura. |
| **Análise da partida** | Precisão (fórmula do Lichess), classificação de cada lance (Brilhante, Ótimo, Melhor… Imprecisão, Erro, Capivarada), gráfico da avaliação e explicação em português de **por que** o lance foi ruim (peça pendurada, garfo, cravada, mate permitido…). Dá para **tentar de novo** cada erro. |
| **Puzzles** | Banco aberto do Lichess, com rating próprio (Glicko), treino por tema (garfo, cravada, mate em 2…), *Corrida* de 3 minutos e **Meus erros**: as posições onde você errou nas suas partidas voltam em repetição espaçada. |
| **Trilha de 43 aulas** | Movimento das peças (com estrelas para coletar), como ler os lances (Cf3, Dxh6, O-O…), regras (roque, en passant, empates), mates básicos contra o motor, táticas, aberturas (Italiana, Londres, Siciliana, Caro-Kann…), finais (oposição, Lucena, Philidor) e estratégia. Todas as posições e soluções são validadas com o Stockfish. |
| **Tabuleiro de análise** | Mova as peças livremente com o Stockfish 18 mostrando as 3 melhores linhas; cole FEN ou PGN (de qualquer site) e o Clawd comenta cada lance. |
| **Progresso** | Elo com gráfico, atividade por dia, resultado contra cada bot, trajetória Peão → Cavalo → Bispo → Torre → Dama → Rei. Exporte/importe o progresso para levar do PC ao celular. |
| **Modo escuro** | Botão 🌙/☀️ na barra lateral (no celular, no topo da tela inicial). Em **Ajustes → Tema** há também *Auto*, que segue o tema do sistema, inclusive no APK. |

| Partida com tutor | Análise |
|---|---|
| ![Partida](docs/partida.png) | ![Análise](docs/analise.png) |

## Como jogar

- **PC (navegador):** abra o site do GitHub Pages do repositório (Settings → Pages mostra o endereço, normalmente `https://stewartzz.github.io/xadrez-tutor/`). No Chrome/Edge, clique em *Instalar* na barra de endereço para ter o app numa janela própria, funcionando offline.
- **Android:** baixe o `XadrezClawd.apk` em **Releases → apk** e instale (permita “instalar de fontes desconhecidas”). Versões novas instalam por cima sem perder o progresso.

### Ativar o GitHub Pages (uma vez)

Em **Settings → Pages → Build and deployment → Source**, escolha **GitHub Actions**. Depois disso, cada push na `main` publica o site e o APK.
Observação: Pages em repositório **privado** exige GitHub Pro (ou Team/Enterprise). Sem isso, o job “pages” falha, mas o APK continua sendo gerado normalmente.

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

**Tecnologia:** Vite + Preact + TypeScript, chess.js para as regras, Stockfish 18 (WebAssembly, num Web Worker) para os bots, a análise e o tutor. O APK é uma WebView que serve o mesmo build de dentro do aplicativo (sem internet).

## Créditos e licenças

- [Stockfish 18](https://stockfishchess.org/) — GPLv3 (via o pacote `stockfish` do npm, por Nathan Rugg e colaboradores). Se você distribuir o app publicamente, o código-fonte também precisa ficar disponível sob a GPL.
- Peças **cburnett** (Colin M.L. Burnett) — CC BY-SA 3.0, recoloridas nas cores do Claude.
- Puzzles: [banco aberto do Lichess](https://database.lichess.org/#puzzles) — CC0.
- Fontes: Source Serif 4, Hanken Grotesk, JetBrains Mono, Pixelify Sans, Silkscreen — SIL Open Font License.
- Clawd e a identidade visual são inspirados no Claude, da Anthropic.

// Trilha de aulas. Cada aula tem passos: texto (com diagrama), estrelas (mover a peça),
// capturas, exercícios (puzzle), jogar contra o motor a partir de uma posição, linhas de abertura e quizzes.
import type { Arrow } from '../ui/Board';
import type { Accept } from '../ui/usePuzzle';

export type Step =
  | { t: 'text'; say: string[]; text?: string; fen?: string; arrows?: Arrow[]; marks?: Record<string, string>; flip?: boolean }
  | { t: 'stars'; say: string[]; fen: string; stars: string[] }
  | { t: 'capture'; say: string[]; fen: string }
  | { t: 'puzzle'; say: string[]; fen: string; moves: string[]; accept?: Accept; ok?: string[]; text?: string; alt?: string[] }
  | { t: 'play'; say: string[]; fen: string; goal: 'mate' | 'promote' | 'draw'; maxMoves: number; ok?: string[]; text?: string; tips?: string[] }
  | { t: 'line'; say: string[]; side: 'w' | 'b'; moves: string; notes: Record<number, string>; text?: string }
  | { t: 'quiz'; say: string[]; fen?: string; arrows?: Arrow[]; marks?: Record<string, string>; options: string[]; answer: number; explain: string[]; flip?: boolean };

export interface Lesson { id: string; title: string; sub: string; icon: string; steps: Step[]; theme?: string }
export interface Chapter { id: string; title: string; desc: string; lessons: Lesson[] }

const A = (from: string, to: string, color: Arrow['color'] = 'clay'): Arrow => ({ from, to, color });

export const CHAPTERS: Chapter[] = [
  {
    id: 'pecas', title: 'Primeiros passos', desc: 'O tabuleiro e como cada peça se move.',
    lessons: [
      {
        id: 'tabuleiro', title: 'O tabuleiro', sub: 'colunas, fileiras e casas', icon: 'learn',
        steps: [
          { t: 'text', say: ['> o tabuleiro tem *64 casas*.', '// 8 colunas (a até h) e 8 fileiras (1 até 8).'], text: 'Cada casa tem um nome: a letra da <b>coluna</b> + o número da <b>fileira</b>. A casa marcada é a <b>e4</b>. As brancas começam embaixo (fileiras 1 e 2) e as pretas em cima (7 e 8). Dica para montar: a casa do canto direito de cada jogador é sempre <b>branca</b>.', fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { e4: 'mark-target' } },
          { t: 'quiz', say: ['? qual é o nome da casa marcada?'], fen: '8/8/8/8/8/8/8/8 w - - 0 1', marks: { c6: 'mark-target' }, options: ['c6', 'f3', 'c3', 'f6'], answer: 0, explain: ['+ isso: coluna *c*, fileira *6*.'] },
          { t: 'text', say: ['> a posição inicial:', '// a dama começa na casa da sua cor:', '// dama branca em casa branca (d1).'], text: 'Fileira de trás: torre, cavalo, bispo, <b>dama</b>, <b>rei</b>, bispo, cavalo, torre. Na frente, oito peões. As brancas sempre começam.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', marks: { d1: 'mark-target', d8: 'mark-target' } },
          { t: 'quiz', say: ['? onde fica o rei branco no início?'], fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', options: ['d1', 'e1', 'e8', 'c1'], answer: 1, explain: ['+ e1! o rei fica ao lado da dama.'] },
        ],
      },
      {
        id: 'torre', title: 'A torre', sub: 'linhas retas', icon: 'r',
        steps: [
          { t: 'text', say: ['> a *torre* anda em linha reta:', '// para frente, para trás e para os lados,', '// quantas casas quiser (sem pular peças).'], fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', arrows: [A('d4', 'd8'), A('d4', 'd1'), A('d4', 'a4'), A('d4', 'h4')] },
          { t: 'stars', say: ['> pegue todas as estrelas com a torre!'], fen: '8/8/8/8/8/8/8/R7 w - - 0 1', stars: ['a5', 'e5', 'e8'] },
          { t: 'stars', say: ['> mais estrelas. use o menor número de lances.'], fen: '8/8/8/8/3R4/8/8/8 w - - 0 1', stars: ['d8', 'h8', 'h1', 'a1'] },
          { t: 'stars', say: ['> última!'], fen: '8/8/8/8/8/8/8/7R w - - 0 1', stars: ['c1', 'c6', 'f6', 'f3'] },
        ],
      },
      {
        id: 'bispo', title: 'O bispo', sub: 'diagonais', icon: 'b',
        steps: [
          { t: 'text', say: ['> o *bispo* anda nas diagonais,', '// quantas casas quiser.', '// ele nunca muda a cor da casa!'], fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', arrows: [A('d4', 'h8'), A('d4', 'a7'), A('d4', 'a1'), A('d4', 'g1')] },
          { t: 'stars', say: ['> pegue as estrelas com o bispo.'], fen: '8/8/8/8/8/8/8/2B5 w - - 0 1', stars: ['e3', 'g5', 'd8'] },
          { t: 'stars', say: ['> este bispo anda nas casas claras.'], fen: '8/8/8/8/8/8/8/5B2 w - - 0 1', stars: ['b5', 'e8', 'h5'] },
          { t: 'stars', say: ['> mais uma!'], fen: '8/8/8/8/3B4/8/8/8 w - - 0 1', stars: ['c5', 'a7', 'g1', 'h2'] },
        ],
      },
      {
        id: 'dama', title: 'A dama', sub: 'a peça mais forte', icon: 'q',
        steps: [
          { t: 'text', say: ['> a *dama* = torre + bispo.', '// anda em linha reta E em diagonal.', '// é a peça mais forte do jogo.'], fen: '8/8/8/8/3Q4/8/8/8 w - - 0 1', arrows: [A('d4', 'd8'), A('d4', 'h8'), A('d4', 'h4'), A('d4', 'g1'), A('d4', 'd1'), A('d4', 'a1'), A('d4', 'a4'), A('d4', 'a7')] },
          { t: 'stars', say: ['> pegue as estrelas com a dama.'], fen: '8/8/8/8/8/8/8/3Q4 w - - 0 1', stars: ['d5', 'h5', 'e8', 'a4'] },
          { t: 'stars', say: ['> agora em 4 lances!'], fen: '8/8/8/8/8/8/8/Q7 w - - 0 1', stars: ['c3', 'c7', 'g7', 'g3'] },
        ],
      },
      {
        id: 'rei', title: 'O rei', sub: 'uma casa por vez', icon: 'k',
        steps: [
          { t: 'text', say: ['> o *rei* anda uma casa,', '// em qualquer direção.', '// ele é a peça mais importante: se for', '// capturado (xeque-mate), o jogo acaba.'], fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', marks: { c5: 'mark-blue', d5: 'mark-blue', e5: 'mark-blue', c4: 'mark-blue', e4: 'mark-blue', c3: 'mark-blue', d3: 'mark-blue', e3: 'mark-blue' } },
          { t: 'stars', say: ['> leve o rei até as estrelas.'], fen: '8/8/8/8/8/8/8/4K3 w - - 0 1', stars: ['e2', 'f3', 'g4', 'h5'] },
          { t: 'stars', say: ['> mais uma volta.'], fen: '8/8/8/8/3K4/8/8/8 w - - 0 1', stars: ['c5', 'b6', 'c7', 'd8'] },
        ],
      },
      {
        id: 'cavalo', title: 'O cavalo', sub: 'o pulo em L', icon: 'n',
        steps: [
          { t: 'text', say: ['> o *cavalo* anda em "L":', '// 2 casas numa direção + 1 para o lado.', '// é a única peça que *pula* outras.'], fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', marks: { c6: 'mark-blue', e6: 'mark-blue', f5: 'mark-blue', f3: 'mark-blue', e2: 'mark-blue', c2: 'mark-blue', b3: 'mark-blue', b5: 'mark-blue' } },
          { t: 'stars', say: ['> pegue as estrelas com o cavalo.'], fen: '8/8/8/8/8/8/8/1N6 w - - 0 1', stars: ['c3', 'd5', 'f6', 'h7'] },
          { t: 'stars', say: ['> o cavalo sempre troca de cor de casa a cada pulo.'], fen: '8/8/8/8/8/8/8/6N1 w - - 0 1', stars: ['f3', 'e5', 'f7', 'h8'] },
          { t: 'stars', say: ['> último desafio do cavalo!'], fen: '8/8/8/8/3N4/8/8/8 w - - 0 1', stars: ['e6', 'c7', 'a8', 'b6'] },
        ],
      },
      {
        id: 'peao', title: 'O peão', sub: 'pra frente, sempre', icon: 'p',
        steps: [
          { t: 'text', say: ['> o *peão* anda 1 casa pra frente.', '// no primeiro lance, pode andar 2.', '// ele captura na *diagonal*, 1 casa à frente.', '// e nunca anda para trás!'], fen: '8/8/8/3p1p2/4P3/8/1P6/8 w - - 0 1', arrows: [A('b2', 'b4', 'olive'), A('e4', 'd5', 'red'), A('e4', 'f5', 'red')] },
          { t: 'stars', say: ['> avance o peão até as estrelas.'], fen: '8/8/8/8/8/8/4P3/8 w - - 0 1', stars: ['e4', 'e5', 'e6'] },
          { t: 'capture', say: ['> capture as peças pretas com o peão.', '// lembre: o peão captura na diagonal.'], fen: '8/8/8/5p2/4p3/3p4/2P5/8 w - - 0 1' },
          { t: 'text', say: ['> *promoção*: quando o peão chega', '// na última fileira, ele vira outra peça', '// (quase sempre uma dama!).'], fen: '8/3P4/8/8/8/8/8/8 w - - 0 1', arrows: [A('d7', 'd8', 'gold')] },
          { t: 'stars', say: ['> leve o peão até o fim e promova!'], fen: '8/8/8/8/8/8/3P4/8 w - - 0 1', stars: ['d4', 'd8'] },
        ],
      },
      {
        id: 'valores', title: 'Quanto vale cada peça', sub: 'peão 1 · cavalo 3 · torre 5 · dama 9', icon: 'q',
        steps: [
          { t: 'text', say: ['> valores aproximados:', '// peão = *1*', '// cavalo = *3*  ·  bispo = *3*', '// torre = *5*', '// dama = *9*', '// rei = o jogo inteiro!'], text: 'Esses números ajudam a decidir trocas. Se você dá uma peça de 3 e recebe uma de 5, ganhou <b>2 pontos</b> de material. Quem tem mais material normalmente vence — mas segurança do rei e atividade das peças também contam.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1' },
          { t: 'quiz', say: ['? qual troca é boa para você?'], options: ['Dar um cavalo e receber uma torre', 'Dar uma torre e receber um bispo', 'Dar a dama e receber uma torre', 'Dar um bispo e receber um peão'], answer: 0, explain: ['+ certo! você dá 3 e recebe 5.', '// ganhar a torre por uma peça menor se chama', '// "ganhar a *qualidade*".'] },
          { t: 'quiz', say: ['? as brancas podem capturar o cavalo em e5.', '? vale a pena?'], fen: '4k3/8/3p4/4n3/8/5N2/8/4K3 w - - 0 1', arrows: [A('f3', 'e5', 'red')], options: ['Sim, é um cavalo de graça', 'Não: o peão d6 recaptura e fica cavalo por cavalo, troca igual'], answer: 1, explain: ['> Cxe5 dxe5: você dá 3 e recebe 3.', '// não perde nada, mas também não ganha.', '// sempre conte *atacantes e defensores*!'] },
        ],
      },
      {
        id: 'notacao', title: 'Como ler os lances', sub: 'Cf3, Dxh6, O-O, +, # e ?', icon: 'book',
        steps: [
          { t: 'text', say: ['> um lance pode ser escrito de dois jeitos:', '// por extenso: *cavalo para f3*', '// ou em notação: {Cf3}', '// a notação é o atalho da lista de lances.'], text: 'Na notação, cada lance é a <b>letra da peça</b> + a <b>casa de destino</b>. É assim que livros, sites e apps escrevem as partidas. Nas falas, o Clawd escreve por extenso (dá para mudar em Ajustes).', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', arrows: [A('g1', 'f3', 'clay')] },
          { t: 'text', say: ['> as letras:', '// *R* = rei · *D* = dama · *T* = torre', '// *B* = bispo · *C* = cavalo', '// o peão não tem letra: {e4} = peão para e4.'], text: 'Em sites em inglês (Lichess, chess.com) as letras mudam: <b>K</b> rei, <b>Q</b> dama, <b>R</b> torre, <b>B</b> bispo e <b>N</b> cavalo.', fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', arrows: [A('e2', 'e4', 'clay')] },
          { t: 'text', say: ['> os sinais:', '// *x* = captura: {Dxh6} = dama captura em h6', '// *+* = xeque · *#* = xeque-mate', '// {O-O} = roque pequeno · {O-O-O} = roque grande'], text: 'Se duas peças iguais podem ir para a mesma casa, aparece também a coluna (ou a fileira) de onde a peça sai: <b>Cbd2</b> = o cavalo da coluna b vai para d2. Na captura de peão, aparece a coluna de origem: <b>exd5</b> = o peão da coluna e captura em d5.', fen: '4k3/8/7p/8/8/8/3Q4/4K3 w - - 0 1', arrows: [A('d2', 'h6', 'red')] },
          { t: 'text', say: ['> na análise, o Clawd marca os lances:', '// *!!* brilhante · *!* ótimo', '// *?!* imprecisão · *?* erro · *??* capivarada'], text: 'Então <b>Dxh6?</b> quer dizer: a dama capturou em h6, mas foi um erro.' },
          { t: 'quiz', say: ['? o que significa {Cf3}?'], options: ['Cavalo vai para f3', 'Captura em f3', 'Xeque na casa f3', 'Peão vai para f3'], answer: 0, explain: ['+ isso! *C* = cavalo e *f3* é a casa de destino.'] },
          { t: 'quiz', say: ['? e {Dxh6}?'], fen: '4k3/8/7p/8/8/8/3Q4/4K3 w - - 0 1', options: ['Dama vai para h6 sem capturar', 'Dama captura a peça em h6', 'Dama dá xeque-mate em h6', 'Peão captura em h6'], answer: 1, explain: ['+ certo: o *x* quer dizer captura.'] },
          { t: 'quiz', say: ['? o que o *#* quer dizer em {Dh5#}?'], options: ['Xeque', 'Xeque-mate', 'Erro', 'Roque'], answer: 1, explain: ['+ isso! *+* é xeque e *#* é xeque-mate.'] },
          { t: 'quiz', say: ['? e o *?* em {Dxh6?}'], options: ['Um lance muito bom', 'Um erro', 'Uma pergunta para o adversário', 'Que foi xeque'], answer: 1, explain: ['+ exato: *?* é erro, *??* é capivarada e *!* é um lance bom.'] },
        ],
      },
    ],
  },
  {
    id: 'regras', title: 'Regras importantes', desc: 'Capturas, xeque, mate, roque, en passant e empates.',
    lessons: [
      {
        id: 'capturar', title: 'Capturando', sub: 'tirar as peças do adversário', icon: 'x',
        steps: [
          { t: 'text', say: ['> para capturar, mova sua peça para a casa', '// da peça adversária. ela sai do jogo.', '// as peças capturam do mesmo jeito que andam', '// (menos o peão, que captura na diagonal).'], fen: '8/8/8/3p4/8/8/8/3R4 w - - 0 1', arrows: [A('d1', 'd5', 'red')] },
          { t: 'capture', say: ['> capture todos os peões com a torre!'], fen: '8/8/p4p2/8/8/8/5p2/R7 w - - 0 1' },
          { t: 'capture', say: ['> agora com o cavalo.'], fen: 'p7/8/1p6/3p4/8/2N5/8/8 w - - 0 1' },
          { t: 'capture', say: ['> e com a dama!'], fen: '8/3p4/8/8/1p4p1/8/8/3Q4 w - - 0 1' },
        ],
      },
      {
        id: 'xeque', title: 'Xeque', sub: 'atacar o rei', icon: 'k',
        steps: [
          { t: 'text', say: ['> *xeque* = o rei está sendo atacado.', '// quem está em xeque é OBRIGADO a sair', '// do xeque no próximo lance.'], fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', arrows: [A('a1', 'a8', 'olive')] },
          { t: 'puzzle', say: ['> dê xeque no rei preto com a torre.'], fen: '4k3/8/8/8/8/8/8/R3K3 w - - 0 1', moves: ['a1a8'], accept: 'check', ok: ['+ xeque! o rei preto vai ter que fugir.'] },
          { t: 'puzzle', say: ['> dê xeque com o bispo.'], fen: '4k3/8/8/8/8/8/8/4KB2 w - - 0 1', moves: ['f1b5'], accept: 'check', ok: ['+ xeque na diagonal!'] },
          { t: 'puzzle', say: ['> dê xeque com o cavalo.'], fen: '4k3/8/8/8/4N3/8/8/4K3 w - - 0 1', moves: ['e4d6'], accept: 'check', ok: ['+ o cavalo ataca o rei!'] },
          { t: 'text', say: ['> há *3 jeitos* de sair do xeque:', '// 1. mover o rei para uma casa segura', '// 2. *bloquear* colocando uma peça no meio', '// 3. *capturar* a peça que dá xeque'], fen: '6k1/8/8/8/8/3B4/5PPP/r5K1 w - - 0 1', arrows: [A('a1', 'g1', 'red')] },
          { t: 'puzzle', say: ['> você está em xeque! fuja com o rei.'], fen: '4k3/8/8/8/8/8/3PP3/r3K3 w - - 0 1', moves: ['e1f2'], accept: 'any', ok: ['+ isso! a única casa segura era f2.'] },
          { t: 'puzzle', say: ['> xeque de novo! o rei não tem para onde ir.', '// *bloqueie* o xeque, mas numa casa', '// protegida (senão a torre captura de novo).'], fen: '6k1/8/8/8/8/3B4/5PPP/r5K1 w - - 0 1', moves: ['d3f1'], accept: 'exact', ok: ['+ Bf1! bloqueou, e o rei protege o bispo.', '// Bb1?? perderia: Txb1 seria mate.'] },
          { t: 'puzzle', say: ['> o cavalo dá xeque. *capture* ele!'], fen: '6k1/8/8/2b5/8/6n1/6PP/7K w - - 0 1', moves: ['h2g3'], accept: 'any', ok: ['+ capturou o atacante. sem atacante, sem xeque!'] },
        ],
      },
      {
        id: 'mate', title: 'Xeque-mate', sub: 'o objetivo do jogo', icon: 'k',
        steps: [
          { t: 'text', say: ['> *xeque-mate*: o rei está em xeque e', '// não tem como escapar (nem fugir, nem', '// bloquear, nem capturar). fim de jogo!'], fen: '3R2k1/5ppp/8/8/8/8/8/6K1 b - - 0 1', arrows: [A('d8', 'g8', 'red')] },
          { t: 'puzzle', say: ['> dê xeque-mate em 1 lance.', '// dica: o rei preto está preso pelos', '// próprios peões...'], fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', moves: ['a1a8'], accept: 'mate', ok: ['+ mate no corredor! um padrão MUITO comum.'] },
          { t: 'puzzle', say: ['> mate em 1 com a dama.'], fen: '7k/3Q4/6K1/8/8/8/8/8 w - - 0 1', moves: ['d7g7'], accept: 'mate', ok: ['+ mate! a dama ataca o rei, e o rei branco', '// fecha as casas de fuga.'] },
          { t: 'puzzle', say: ['> mate em 1 com o cavalo!'], fen: '6rk/6pp/8/6N1/8/8/8/6K1 w - - 0 1', moves: ['g5f7'], accept: 'mate', ok: ['+ *mate abafado*: o rei ficou preso pelas', '// próprias peças.'] },
          { t: 'puzzle', say: ['> mate em 1 com a torre.'], fen: '3k4/8/3K4/8/8/8/8/7R w - - 0 1', moves: ['h1h8'], accept: 'mate', ok: ['+ o rei branco cobre a fuga e a torre dá mate.'] },
          { t: 'puzzle', say: ['> o famoso *mate do pastor*. ache o mate!'], fen: 'r1bqkbnr/pppp1ppp/2n5/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 4 4', moves: ['h5f7'], accept: 'mate', ok: ['+ Dxf7#! o ponto f7 só era defendido pelo rei.', '// (na aula de aberturas você aprende a defender)'] },
        ],
      },
      {
        id: 'roque', title: 'Roque', sub: 'proteger o rei', icon: 'k',
        steps: [
          { t: 'text', say: ['> o *roque* move rei e torre juntos:', '// o rei anda 2 casas para o lado e a torre', '// pula para o outro lado dele.', '// para rocar: arraste o rei 2 casas.'], text: 'Regras: rei e torre ainda não se moveram; nenhuma peça entre eles; o rei <b>não pode</b> estar em xeque, nem passar ou parar numa casa atacada. <b>Roque pequeno</b> (O-O) no lado do rei, <b>roque grande</b> (O-O-O) no lado da dama.', fen: 'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1', arrows: [A('e1', 'g1', 'olive'), A('h1', 'f1', 'olive')] },
          { t: 'puzzle', say: ['> faça o roque pequeno.'], fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 8', moves: ['e1g1'], accept: 'exact', ok: ['+ rei seguro, torre ativa!'] },
          { t: 'puzzle', say: ['> agora o roque grande.'], fen: 'r3k2r/pppq1ppp/2npbn2/2b1p3/2B1P3/2NPBN2/PPPQ1PPP/R3K2R w KQkq - 4 8', moves: ['e1c1'], accept: 'exact', ok: ['+ roque grande! a torre foi para d1.'] },
          { t: 'quiz', say: ['? as brancas podem fazer o roque pequeno?'], fen: '4k3/8/8/8/2b5/8/8/4K2R w K - 0 1', arrows: [A('c4', 'f1', 'red')], options: ['Sim', 'Não: o rei passaria por f1, que está atacado'], answer: 1, explain: ['+ certo! o bispo preto ataca f1.', '// o rei não pode passar por casa atacada.'] },
        ],
      },
      {
        id: 'enpassant', title: 'En passant', sub: 'a captura especial do peão', icon: 'p',
        steps: [
          { t: 'text', say: ['> *en passant* ("de passagem"):', '// se um peão adversário anda 2 casas e para', '// AO LADO do seu peão, você pode capturá-lo', '// como se ele tivesse andado só 1.', '// só vale no lance seguinte!'], fen: 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', arrows: [A('e5', 'f6', 'olive')], marks: { f5: 'mark-bad' } },
          { t: 'puzzle', say: ['> as pretas acabaram de jogar f7-f5.', '// capture en passant!'], fen: 'rnbqkbnr/ppp1p1pp/8/3pPp2/8/8/PPPP1PPP/RNBQKBNR w KQkq f6 0 3', moves: ['e5f6'], accept: 'exact', ok: ['+ exf6 e.p.! o peão de f5 sumiu.'] },
        ],
      },
      {
        id: 'promocao', title: 'Promoção', sub: 'o peão vira dama', icon: 'p',
        steps: [
          { t: 'puzzle', say: ['> promova o peão a dama!'], fen: '8/4P1k1/8/8/8/8/8/4K3 w - - 0 1', moves: ['e7e8q'], accept: 'exact', ok: ['+ nova dama! agora é só dar mate.'] },
          { t: 'text', say: ['> você pode promover a dama, torre,', '// bispo ou cavalo. quase sempre a dama é', '// melhor, mas às vezes o cavalo dá um', '// xeque que a dama não daria!'], fen: '8/8/8/8/8/8/k1p5/2K5 b - - 0 1' },
        ],
      },
      {
        id: 'empates', title: 'Empates', sub: 'afogamento e outros', icon: 'k',
        steps: [
          { t: 'text', say: ['> jeitos de empatar:', '// *afogamento*: quem joga NÃO está em xeque', '//   mas não tem nenhum lance legal.', '// *repetição*: a mesma posição 3 vezes.', '// *50 lances* sem captura nem lance de peão.', '// *material insuficiente* (ex.: rei x rei).', '// ou por *acordo* entre os jogadores.'], fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1' },
          { t: 'quiz', say: ['? pretas jogam. o que acontece?'], fen: '7k/5Q2/6K1/8/8/8/8/8 b - - 0 1', options: ['Xeque-mate, brancas venceram', 'Empate por afogamento', 'As pretas jogam Rg8'], answer: 1, explain: ['+ afogamento! o rei não está em xeque,', '// mas todas as casas estão atacadas.', '// com uma dama a mais, isso é um desastre!'] },
          { t: 'puzzle', say: ['> dê mate, mas CUIDADO para não afogar!'], fen: '7k/4Q3/6K1/8/8/8/8/8 w - - 0 1', moves: ['e7e8'], accept: 'mate', ok: ['+ mate! (Df7?? seria afogamento)'] },
        ],
      },
    ],
  },
  {
    id: 'mates', title: 'Mates básicos', desc: 'Dê mate com vantagem de material, contra o motor.',
    lessons: [
      {
        id: 'mate-dama', title: 'Mate com dama', sub: 'dama + rei contra rei', icon: 'q',
        steps: [
          { t: 'text', say: ['> técnica: use a dama para *encolher a caixa*', '// do rei (a dama a um pulo de cavalo dele).', '// quando ele estiver na borda, traga seu', '// *rei* para ajudar e dê o mate.', '! cuidado com o afogamento!'], fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1' },
          { t: 'play', say: ['> dê mate em até 20 lances.', '// o motor vai defender as pretas.'], fen: '8/8/8/4k3/8/8/8/3QK3 w - - 0 1', goal: 'mate', maxMoves: 20, ok: ['+ mate com a dama dominado!'], tips: ['> o plano, passo a passo:', '// 1. dama a um *pulo de cavalo* do rei dele:', '//    a caixa encolhe sem dar xeque.', '// 2. ele chegou na borda? pare de mexer a dama', '//    e traga *seu rei* para perto.', '// 3. com o rei ajudando, a dama dá o mate.', '! nunca deixe o rei dele sem lances e sem', '// xeque: isso é afogamento (empate).'] },
        ],
      },
      {
        id: 'mate-torre', title: 'Mate com torre', sub: 'torre + rei contra rei', icon: 'r',
        steps: [
          { t: 'text', say: ['> com a torre é mais lento:', '// 1. a torre corta o rei numa fileira/coluna', '// 2. seu rei se aproxima *de frente* para o', '//    rei dele (oposição)', '// 3. xeque da torre empurra ele para a borda'], fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', arrows: [A('a1', 'a4', 'olive')] },
          { t: 'play', say: ['> dê mate em até 35 lances.'], fen: '8/8/8/4k3/8/8/8/R3K3 w - - 0 1', goal: 'mate', maxMoves: 35, ok: ['+ excelente! esse mate é essencial.'], tips: ['> o método da *caixa* (toque em *Ver caixa*):', '// 1. a torre corta o rei numa fileira/coluna:', '//    ele fica preso num retângulo, a caixa.', '// 2. traga *seu rei* na direção do rei dele.', '// 3. reis frente a frente, uma casa entre eles?', '//    xeque com a torre: a caixa perde uma fileira.', '// 4. não estão frente a frente? faça um *lance*', '//    *de espera* com a torre, longe do rei dele.', '! não deixe a torre perto do rei dele sem', '// proteção: ele captura e vira empate.'] },
        ],
      },
      {
        id: 'mate-escadinha', title: 'Escadinha', sub: 'duas torres', icon: 'r',
        steps: [
          { t: 'text', say: ['> duas torres dão mate sozinhas:', '// uma dá xeque, a outra corta a próxima', '// fileira. vão subindo como uma *escada*.'], fen: '8/8/8/3k4/8/8/R7/1R2K3 w - - 0 1', arrows: [A('a2', 'a5', 'olive'), A('b1', 'b6', 'olive')] },
          { t: 'play', say: ['> faça a escadinha! até 12 lances.'], fen: '8/8/8/3k4/8/8/R7/1R2K3 w - - 0 1', goal: 'mate', maxMoves: 12, ok: ['+ escadinha perfeita!'], tips: ['> a escadinha:', '// uma torre dá xeque, a outra segura a fileira', '// de cima. depois a de trás pula para a frente', '// com xeque, e assim vão subindo.', '! se o rei encostar numa torre, leve essa torre', '// para o outro lado do tabuleiro, longe dele.'] },
        ],
      },
    ],
  },
  {
    id: 'taticas', title: 'Táticas', desc: 'Os padrões que ganham partidas.',
    lessons: [
      {
        id: 'pendurada', title: 'Peças penduradas', sub: 'conte atacantes e defensores', icon: 'p', theme: 'hangingPiece',
        steps: [
          { t: 'text', say: ['> peça *pendurada* = atacada e sem defesa', '// suficiente. é a causa nº 1 de derrotas!', '// conte: quantas peças atacam? quantas', '// defendem? se ataque > defesa, ela cai.'], fen: '4k3/8/8/3n4/8/8/8/3RK3 w - - 0 1', arrows: [A('d1', 'd5', 'red')], marks: { d5: 'mark-bad' } },
          { t: 'puzzle', say: ['> o cavalo branco pulou em c7 e ataca', '// sua torre. mas... quem defende ele?'], fen: 'rnbqkb1r/ppN2pp1/3p1n1p/2p5/4PB2/8/PPP2PPP/R2QKBNR b KQkq - 1 7', moves: ['d8c7'], accept: 'exact', ok: ['+ Dxc7! ninguém defendia o cavalo: peça de graça.'] },
          { t: 'puzzle', say: ['> as damas estão se encarando.', '// a dama branca tem algum defensor?'], fen: 'rn2kbnr/1ppb1pp1/p3p2p/3pP1q1/P2P2Q1/3B4/1PPN1PPP/R1B1K1NR b KQkq - 3 7', moves: ['g5g4'], accept: 'exact', ok: ['+ Dxg4! a dama branca estava pendurada.', '// antes de cada lance: "o que está sem defesa?"'] },
          { t: 'puzzle', say: ['> o cavalo preto em b4 é defendido pelo', '// peão c5. mesmo assim, vale capturar?'], fen: 'r1bqkb1r/p4ppp/1p2pn2/2pp4/Pn6/2PPPN1P/1P1N1PP1/R1BQKB1R w KQkq - 1 8', moves: ['c3b4'], accept: 'exact', ok: ['+ cxb4! peão (1) por cavalo (3): mesmo com', '// a recaptura, você ganha 2 pontos.'] },
        ],
      },
      {
        id: 'garfo', title: 'Garfo', sub: 'atacar duas peças de uma vez', icon: 'n', theme: 'fork',
        steps: [
          { t: 'text', say: ['> *garfo*: uma peça ataca duas ao mesmo', '// tempo. o adversário só salva uma.', '// o cavalo é o rei dos garfos!'], fen: 'r3k3/2N5/8/8/8/8/8/4K3 b - - 0 1', arrows: [A('c7', 'e8', 'red'), A('c7', 'a8', 'red')] },
          { t: 'puzzle', say: ['> ache o garfo de cavalo!'], fen: 'r3k2r/ppp2ppp/8/1N6/8/8/PPP2PPP/4K2R w Kkq - 0 1', moves: ['b5c7'], accept: 'exact', ok: ['+ Cc7+! xeque no rei e ataque na torre.'] },
          { t: 'puzzle', say: ['> garfo real: rei e dama!'], fen: 'r1q1k2r/pp3ppp/8/1N6/8/8/PPP2PPP/R3K2R w KQkq - 0 1', moves: ['b5d6'], accept: 'exact', ok: ['+ Cd6+! depois do rei sair, a dama cai.'] },
          { t: 'puzzle', say: ['> até o peão dá garfo!'], fen: 'r3k2r/pp3ppp/2n1b3/8/2PP4/2N2N2/PP3PPP/R3K2R w KQkq - 0 1', moves: ['d4d5'], accept: 'exact', ok: ['+ d5! ataca cavalo e bispo (e o peão c4', '// protege d5). um deles cai.'] },
        ],
      },
      {
        id: 'cravada', title: 'Cravada', sub: 'a peça que não pode se mexer', icon: 'b', theme: 'pin',
        steps: [
          { t: 'text', say: ['> *cravada*: uma peça não pode sair da linha', '// porque deixaria uma peça mais valiosa', '// (ou o rei!) exposta atrás dela.', '// cravada no rei = *absoluta* (ilegal mover).'], fen: 'r1bqkbnr/pppp1ppp/2n5/1B2p3/4P3/5N2/PPPP1PPP/RNBQK2R b KQkq - 3 3', arrows: [A('b5', 'e8', 'red')], marks: { c6: 'mark-bad' } },
          { t: 'puzzle', say: ['> crave a dama preta no rei!'], fen: '4k3/3q4/8/8/P7/8/8/4KB2 w - - 0 1', moves: ['f1b5'], accept: 'exact', ok: ['+ Bb5! a dama não pode sair: ou entrega a', '// dama pelo bispo, ou fica parada.'] },
          { t: 'text', say: ['> atacar a peça cravada com um *peão*', '// costuma ganhar material: ela não pode fugir!', '// pense: "crave e ataque".'], fen: 'r1bqk2r/pppp1ppp/2n2n2/4p3/1bB1P3/2NP1N2/PPP2PPP/R1BQK2R w KQkq - 1 5' },
        ],
      },
      {
        id: 'espeto', title: 'Espeto', sub: 'a cravada ao contrário', icon: 'r', theme: 'skewer',
        steps: [
          { t: 'text', say: ['> *espeto*: você ataca uma peça valiosa', '// (ou o rei); ela foge e você captura a', '// peça que estava ATRÁS dela.'], fen: '8/8/8/R3k2q/8/8/8/6K1 b - - 0 1', arrows: [A('a5', 'h5', 'red')] },
          { t: 'puzzle', say: ['> espete o rei e ganhe a dama!'], fen: '8/8/8/4k2q/8/8/8/R5K1 w - - 0 1', moves: ['a1a5', 'e5f6', 'a5h5'], accept: 'exact', ok: ['+ xeque, o rei sai, e a dama cai!'] },
        ],
      },
      {
        id: 'descoberto', title: 'Ataque descoberto', sub: 'e o xeque duplo', icon: 'b', theme: 'discoveredAttack',
        steps: [
          { t: 'text', say: ['> *ataque descoberto*: você move uma peça e', '// "descobre" o ataque de outra que estava', '// atrás. são DUAS ameaças num lance só.', '// se as duas dão xeque: *xeque duplo* — só', '// o rei pode se mexer!'], fen: '4k3/1q6/8/8/4N3/8/8/4RK2 w - - 0 1', arrows: [A('e1', 'e8', 'red'), A('e4', 'd6', 'olive')] },
          { t: 'puzzle', say: ['> mova o cavalo descobrindo o xeque da torre', '// e atacando a dama ao mesmo tempo!', '// (melhor ainda se o cavalo TAMBÉM der xeque)'], fen: '4k3/1q6/8/8/4N3/8/8/4RK2 w - - 0 1', moves: ['e4d6'], alt: ['e4c5'], accept: 'exact', ok: ['+ xeque descoberto e a dama em b7 está atacada!', '// com {Cd6+} é *xeque duplo*: torre E cavalo', '// dão xeque e só o rei pode se mexer.'] },
        ],
      },
      {
        id: 'corredor', title: 'Mate no corredor', sub: 'cuidado com a última fileira', icon: 'r', theme: 'backRankMate',
        steps: [
          { t: 'text', say: ['> rei atrás de 3 peões, sem "respiro":', '// uma torre ou dama na última fileira = mate.', '// prevenção: abra uma *luft* (h3 ou g3).'], fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1', arrows: [A('d1', 'd8', 'red')] },
          { t: 'puzzle', say: ['> mate em 1!'], fen: '1r4k1/5ppp/8/8/8/8/5PPP/1R4K1 w - - 0 1', moves: ['b1b8'], accept: 'mate', ok: ['+ capturou a torre com mate no corredor!'] },
        ],
      },
      {
        id: 'checklist', title: 'Anti-capivarada', sub: 'a rotina antes de cada lance', icon: 'bulb',
        steps: [
          { t: 'text', say: ['> a rotina que separa iniciantes de', '// jogadores fortes. ANTES de cada lance:', '1. o que o lance dele *ameaça*?', '2. tenho *xeques, capturas ou ameaças*?', '3. meu lance deixa alguma peça *pendurada*?', '4. e o rei, está seguro?'], text: 'Faça isso em TODO lance, mesmo os "óbvios". No começo parece lento; com o tempo vira automático. É o hábito que mais faz subir o Elo de quem está começando.' },
          { t: 'quiz', say: ['? o adversário acabou de jogar. qual é', '? a PRIMEIRA pergunta que você faz?'], options: ['Qual é o meu plano?', 'O que o lance dele ameaça?', 'Qual peça eu ainda não desenvolvi?'], answer: 1, explain: ['+ sempre comece pelo lance dele!', '// metade das capivaradas vem de não ver', '// a ameaça do adversário.'] },
          { t: 'quiz', say: ['? pretas acabaram de jogar ...Cd4.', '? o que elas ameaçam?'], fen: 'r1bqkb1r/pppp1ppp/5n2/4p3/2BnP3/5N2/PPPP1PPP/RNBQK2R w KQkq - 6 5', arrows: [A('d4', 'f3', 'red')], options: ['Nada de especial', 'Cxf3+ estragando seus peões do roque', 'Mate em 1'], answer: 1, explain: ['+ isso: Cxf3+ e depois de gxf3 seu roque', '// fica com os peões quebrados.'] },
        ],
      },
    ],
  },
  {
    id: 'aberturas', title: 'Aberturas', desc: 'Princípios e as aberturas mais úteis, lance por lance.',
    lessons: [
      {
        id: 'principios', title: 'Princípios da abertura', sub: 'centro, desenvolvimento, roque', icon: 'learn',
        steps: [
          { t: 'text', say: ['> os 5 mandamentos da abertura:', '1. ocupe e controle o *centro* (e4 d4 e5 d5)', '2. *desenvolva* cavalos e bispos', '3. faça o *roque* cedo', '4. não mova a mesma peça 2x sem motivo', '5. não tire a *dama* cedo demais'], fen: 'r1bqk2r/pppp1ppp/2n2n2/2b1p3/2B1P3/3P1N2/PPP2PPP/RNBQ1RK1 b kq - 0 5', marks: { e4: 'mark-good', d4: 'mark-good', e5: 'mark-good', d5: 'mark-good' } },
          { t: 'quiz', say: ['? qual lance segue os princípios?'], fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq - 0 2', options: ['Cf3, desenvolvendo e atacando e5', 'h4, avançando um peão da borda', 'Dh5, saindo com a dama'], answer: 0, explain: ['+ Cf3! desenvolve uma peça e ainda ataca.'] },
        ],
      },
      {
        id: 'italiana', title: 'Abertura Italiana', sub: 'de brancas · 1.e4 e5 2.Cf3 Cc6 3.Bc4', icon: 'b',
        steps: [
          { t: 'line', say: ['> jogue as brancas na *Italiana*.', '// eu jogo as pretas. siga os comentários!'], side: 'w', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3 d6 O-O O-O Re1 a6 Bb3', notes: {
            0: 'e4: ocupa o centro e libera o bispo e a dama.', 1: '...e5: as pretas também ocupam o centro.', 2: 'Cf3: desenvolve atacando o peão de e5.', 3: '...Cc6: defende o peão e desenvolve.', 4: 'Bc4: o bispo mira f7, o ponto fraco perto do rei preto.', 5: '...Bc5: o bispo preto mira f2 do mesmo jeito.', 6: 'c3: prepara d4 e dá uma casa ao bispo.', 7: '...Cf6: desenvolve e ataca e4.', 8: 'd3: protege e4. jogo sólido e calmo (o "Pianissimo").', 9: '...d6: estrutura sólida também.', 10: 'O-O: roque! rei seguro.', 11: '...O-O.', 12: 'Te1: torre no centro, apoiando e4.', 13: '...a6: espaço e casa para o bispo.', 14: 'Bb3: recua o bispo antes que ...b5 ou ...Ca5 o incomodem.',
          }, text: 'Ideia: desenvolvimento rápido, pressão em f7 e um centro sólido. Uma ótima primeira abertura.' },
        ],
      },
      {
        id: 'londres', title: 'Sistema Londres', sub: 'de brancas · 1.d4 e 2.Bf4', icon: 'b',
        steps: [
          { t: 'line', say: ['> o *Londres*: sempre o mesmo esquema,', '// quase não importa o que as pretas façam.'], side: 'w', moves: 'd4 d5 Bf4 Nf6 e3 e6 Nf3 c5 c3 Nc6 Nbd2 Bd6 Bg3 O-O Bd3', notes: {
            0: 'd4: centro.', 2: 'Bf4: o bispo sai ANTES do e3 (senão fica preso).', 4: 'e3: cria a "pirâmide" e3-d4-c3.', 6: 'Cf3: desenvolve.', 8: 'c3: sustenta d4. estrutura sólida como pedra.', 10: 'Cbd2: desenvolve sem bloquear o peão c.', 12: 'Bg3: se ...Bxg3, você retoma hxg3 e abre a coluna h.', 14: 'Bd3: o bispo mira h7. depois vem o roque.',
          }, text: 'Bom para quem quer um plano fixo: bispo em f4, peões em c3-d4-e3, cavalos em f3 e d2, bispo em d3, roque.' },
        ],
      },
      {
        id: 'gambito-dama', title: 'Gambito da Dama', sub: 'de brancas · 1.d4 d5 2.c4', icon: 'q',
        steps: [
          { t: 'line', say: ['> o *Gambito da Dama*: as brancas oferecem', '// o peão c4 para ganhar o centro.'], side: 'w', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7 e3 O-O Nf3 h6 Bh4 b6 cxd5', notes: {
            0: 'd4: centro.', 2: 'c4: o gambito! ataca d5. se ...dxc4, as brancas recuperam o peão depois.', 3: '...e6: recusa e defende d5 (Gambito da Dama Recusado).', 4: 'Cc3: mais pressão em d5.', 6: 'Bg5: crava o cavalo f6, que defende d5.', 8: 'e3: abre o bispo de f1.', 10: 'Cf3: desenvolve e prepara o roque.', 12: 'Bh4: mantém a cravada.', 14: 'cxd5: troca no centro para definir a estrutura.',
          } },
        ],
      },
      {
        id: 'espanhola', title: 'Abertura Espanhola', sub: 'de brancas · Ruy López', icon: 'b',
        steps: [
          { t: 'line', say: ['> a *Espanhola*, uma das mais antigas e', '// respeitadas aberturas.'], side: 'w', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7 Re1 b5 Bb3 d6 c3 O-O h3', notes: {
            4: 'Bb5: ataca o cavalo que defende e5. pressão indireta.', 6: 'Ba4: mantém a pressão em c6 (Bxc6 ainda não ganha peão).', 8: 'O-O: roque cedo, o peão e4 está indiretamente protegido.', 10: 'Te1: protege e4.', 12: 'Bb3: o bispo continua mirando f7.', 14: 'c3: prepara d4 e dá uma casa ao bispo em c2.', 16: 'h3: impede ...Bg4. agora d4 vem com força.',
          } },
        ],
      },
      {
        id: 'carokann', title: 'Defesa Caro-Kann', sub: 'de pretas contra 1.e4', icon: 'p',
        steps: [
          { t: 'line', say: ['> contra 1.e4, a *Caro-Kann*: sólida e', '// segura. você joga de pretas.'], side: 'b', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5 Ng3 Bg6 Nf3 Nd7 Bd3 Bxd3 Qxd3 e6', notes: {
            1: '...c6: prepara ...d5 com apoio.', 3: '...d5: desafia o centro.', 5: '...dxe4: troca no centro.', 7: '...Bf5: o bispo sai ANTES do ...e6 (não fica preso).', 9: '...Bg6: recua, mantendo o bispo na diagonal.', 11: '...Cd7: controla e5 e prepara ...Cgf6.', 13: '...Bxd3: troca o bispo ativo das brancas.', 15: '...e6: estrutura sólida. depois: ...Cgf6, ...Be7 e roque.',
          } },
        ],
      },
      {
        id: 'siciliana', title: 'Defesa Siciliana', sub: 'de pretas contra 1.e4', icon: 'p',
        steps: [
          { t: 'line', say: ['> a *Siciliana*: a resposta mais combativa', '// a 1.e4. você joga de pretas.'], side: 'b', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6 Be3 e5 Nb3 Be6', notes: {
            1: '...c5: luta pelo centro (d4) pelo lado. desequilibra o jogo.', 3: '...d6: prepara ...Cf6 e controla e5.', 5: '...cxd4: troca um peão lateral por um central!', 7: '...Cf6: ataca e4.', 9: '...a6: a Najdorf! controla b5 e prepara ...e5 ou ...b5.', 11: '...e5: ganha espaço e expulsa o cavalo.', 13: '...Be6: desenvolve e controla d5, casa-chave.',
          } },
        ],
      },
      {
        id: 'eslava', title: 'Defesa Eslava', sub: 'de pretas contra 1.d4', icon: 'p',
        steps: [
          { t: 'line', say: ['> contra 1.d4 2.c4, a *Eslava*: defende d5', '// com o peão c e mantém o bispo livre.'], side: 'b', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 dxc4 a4 Bf5 e3 e6 Bxc4 Bb4', notes: {
            1: '...d5: centro.', 3: '...c6: defende d5 sem trancar o bispo de c8.', 5: '...Cf6: desenvolve.', 7: '...dxc4: aceita o peão quando as brancas não podem recuperá-lo com facilidade.', 9: '...Bf5: o bispo sai antes de ...e6.', 11: '...e6: abre o bispo de f8.', 13: '...Bb4: crava o cavalo e prepara o roque.',
          } },
        ],
      },
      {
        id: 'contra-pastor', title: 'Defesa contra o Mate do Pastor', sub: 'de pretas · não caia nessa!', icon: 'q',
        steps: [
          { t: 'line', say: ['> muita gente tenta o *mate do pastor*.', '// aprenda a defender e punir!'], side: 'b', moves: 'e4 e5 Bc4 Nc6 Qh5 g6 Qf3 Nf6 Ne2 Bg7 Nbc3 O-O', notes: {
            1: '...e5.', 3: '...Cc6: desenvolve e defende e5.', 5: '...g6!: expulsa a dama e defende. (NUNCA ...Cf6?? por causa de Dxf7#)', 7: '...Cf6!: bloqueia a dama em f3 e defende f7 por outro caminho.', 9: '...Bg7: o bispo no fianqueto.', 11: '...O-O: rei seguro. a dama branca saiu cedo e perdeu tempo.',
          } },
        ],
      },
    ],
  },
  {
    id: 'finais', title: 'Finais', desc: 'Converter vantagem e salvar posições difíceis.',
    lessons: [
      {
        id: 'quadrado', title: 'A regra do quadrado', sub: 'o rei alcança o peão?', icon: 'k',
        steps: [
          { t: 'text', say: ['> desenhe um *quadrado* do peão até a', '// fileira de promoção. se o rei consegue', '// entrar nele (na vez dele), ele alcança', '// o peão. senão, o peão promove!'], fen: '8/8/8/8/P3k3/8/8/7K b - - 0 1', marks: { a4: 'mark-blue', a5: 'mark-blue', a6: 'mark-blue', a7: 'mark-blue', a8: 'mark-blue', b8: 'mark-blue', c8: 'mark-blue', d8: 'mark-blue', e8: 'mark-blue', e7: 'mark-blue', e6: 'mark-blue', e5: 'mark-blue', e4: 'mark-blue', b4: 'mark-blue', c4: 'mark-blue', d4: 'mark-blue' } },
          { t: 'quiz', say: ['? pretas jogam. o rei alcança o peão?'], fen: '8/8/8/8/P3k3/8/8/7K b - - 0 1', options: ['Sim', 'Não'], answer: 0, explain: ['+ sim! o rei está no quadrado: ...Rd5,', '// ...Rc6, ...Rb7 e pega o peão.'] },
          { t: 'quiz', say: ['? e se fossem as BRANCAS a jogar?'], fen: '8/8/8/8/P4k2/8/8/7K w - - 0 1', options: ['O rei alcança', 'O peão promove'], answer: 1, explain: ['+ o rei em f4 está fora do quadrado.', '// a4-a5-a6-a7-a8: o rei chega tarde.'] },
        ],
      },
      {
        id: 'oposicao', title: 'Oposição', sub: 'rei e peão contra rei', icon: 'k',
        steps: [
          { t: 'text', say: ['> *oposição*: reis frente a frente com uma', '// casa entre eles. quem NÃO precisa jogar', '// "tem a oposição" e o outro tem que ceder.', '// com o rei à frente do peão, você ganha!'], fen: '8/8/3k4/8/3K4/3P4/8/8 w - - 0 1', arrows: [A('d4', 'd6', 'gold')] },
          { t: 'play', say: ['> ganhe: promova o peão (sem perdê-lo).', '// dica: rei na frente do peão!'], fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1', goal: 'promote', maxMoves: 15, ok: ['+ peão promovido! técnica de oposição.'], tips: ['> rei *na frente* do peão, não atrás dele.', '// reis frente a frente com uma casa entre eles:', '// quem *não* precisa jogar tem a *oposição*.', '// com a oposição, o rei dele cede e o seu avança.', '// só empurre o peão quando o caminho estiver livre.'] },
          { t: 'play', say: ['> agora mais difícil. pense na oposição!'], fen: '8/8/8/3k4/8/8/3PK3/8 w - - 0 1', goal: 'promote', maxMoves: 25, ok: ['+ excelente técnica de final!'], tips: ['> primeiro o *rei*, depois o peão:', '// leve seu rei para a frente do peão (2 fileiras', '// à frente é o ideal) e brigue pela *oposição*.', '// se empurrar o peão cedo, o rei dele bloqueia', '// e fica empate.'] },
        ],
      },
      {
        id: 'lucena', title: 'Posição de Lucena', sub: 'construir a ponte', icon: 'r',
        steps: [
          { t: 'text', say: ['> final de torres mais importante (vencer):', '// o rei saiu da frente do peão? as torres', '// dão xeques? a solução é *construir a*', '// *ponte*: Tc4! a torre bloqueia os xeques.'], fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1' },
          { t: 'play', say: ['> promova o peão em até 20 lances.'], fen: '1K6/1P1k4/8/8/8/8/r7/2R5 w - - 0 1', goal: 'promote', maxMoves: 20, ok: ['+ ponte construída! Lucena dominada.'], tips: ['> construir a ponte:', '// 1. torre para a 4ª fileira (ela vai bloquear', '//    os xeques depois).', '// 2. rei sai da frente do peão e desce.', '// 3. quando os xeques vierem, coloque a sua torre', '//    no meio: é a *ponte*. aí o peão promove.'] },
        ],
      },
      {
        id: 'philidor', title: 'Posição de Philidor', sub: 'defender o final de torres', icon: 'r',
        steps: [
          { t: 'text', say: ['> como defender torre+peão contra torre:', '// mantenha a torre na *sua 3ª fileira*', '// (6ª deles). quando o peão avançar, desça', '// a torre e dê xeques por trás!'], fen: '4k3/R7/1r6/3KP3/8/8/8/8 b - - 0 1', arrows: [A('b6', 'h6', 'olive')] },
          { t: 'play', say: ['> você é as PRETAS. segure o empate', '// por 20 lances.'], fen: '4k3/R7/1r6/3KP3/8/8/8/8 b - - 0 1', goal: 'draw', maxMoves: 20, ok: ['+ empate garantido. Philidor dominado!'], tips: ['> defesa de Philidor:', '// torre na *6ª fileira* (a sua 3ª): o rei branco', '// não consegue subir.', '// quando o peão chegar na 6ª, desça a torre para', '// a 1ª fileira e dê xeques *por trás*.', '// seu rei fica na frente do peão.'] },
        ],
      },
    ],
  },
  {
    id: 'estrategia', title: 'Estratégia', desc: 'Planos, estruturas de peões e peças ativas.',
    lessons: [
      {
        id: 'estrutura', title: 'Estrutura de peões', sub: 'isolados, dobrados, passados', icon: 'p',
        steps: [
          { t: 'text', say: ['> *peão passado*: nenhum peão adversário', '// pode pará-lo. "peões passados devem', '// avançar!"'], fen: '8/5k2/8/1P6/8/8/5K2/8 w - - 0 1', marks: { b5: 'mark-good' } },
          { t: 'text', say: ['> *peão isolado*: sem peões vizinhos.', '// não pode ser protegido por outro peão;', '// a casa da frente vira um posto para o', '// adversário.'], fen: '4k3/pp3ppp/8/3p4/8/8/PP3PPP/4K3 w - - 0 1', marks: { d5: 'mark-bad', d4: 'mark-hint' } },
          { t: 'text', say: ['> *peões dobrados*: dois na mesma coluna.', '// costumam ser fracos e lentos.'], fen: '4k3/ppp2ppp/8/8/8/2P5/P1P2PPP/4K3 w - - 0 1', marks: { c2: 'mark-bad', c3: 'mark-bad' } },
          { t: 'quiz', say: ['? qual peão branco é passado?'], fen: '4k3/1p3ppp/8/3P4/P7/8/5PPP/4K3 w - - 0 1', options: ['a4', 'd5', 'f2'], answer: 1, explain: ['+ d5! não há peões pretos nas colunas c, d', '// e e para pará-lo.', '// (a4 é barrado pelo peão b7)'] },
        ],
      },
      {
        id: 'pecas-ativas', title: 'Peças ativas', sub: 'colunas abertas, postos avançados', icon: 'r',
        steps: [
          { t: 'text', say: ['> torres adoram *colunas abertas* (sem', '// peões) e a *7ª fileira*.'], fen: '6k1/ppR2ppp/8/8/8/8/PP3PPP/3R2K1 w - - 0 1', marks: { c7: 'mark-good' } },
          { t: 'text', say: ['> *posto avançado*: casa protegida por', '// seu peão que nenhum peão adversário pode', '// atacar. um cavalo ali é um monstro!'], fen: 'r4rk1/pp3ppp/3p4/2pNp3/2P1P3/8/PP3PPP/R4RK1 w - - 0 1', marks: { d5: 'mark-good' } },
          { t: 'text', say: ['> *bispo bom x bispo ruim*: o bispo é', '// ruim quando seus peões estão travados', '// nas casas da mesma cor dele.'], fen: '4k3/8/3p1p2/2pPpPp1/2P1P1P1/4B3/8/4K3 w - - 0 1', marks: { e3: 'mark-bad' } },
        ],
      },
      {
        id: 'planos', title: 'Como fazer um plano', sub: 'quando não há tática', icon: 'learn',
        steps: [
          { t: 'text', say: ['> sem tática no tabuleiro? pergunte:', '1. qual é a *pior* peça minha? melhore-a.', '2. onde estão as *fraquezas* dele?', '3. onde tenho *mais espaço*? ataque ali.', '4. posso trocar peças se estou ganhando?'], text: 'Regras práticas: com vantagem de material, troque peças (não peões). Atacando o rei, evite trocas. Num final, ative o rei: ele vira uma peça forte. E lembre: um plano ruim é melhor que nenhum plano.' },
          { t: 'quiz', say: ['? você tem uma torre a mais. o que fazer?'], options: ['Trocar peças para simplificar', 'Evitar trocas e complicar', 'Oferecer empate'], answer: 0, explain: ['+ com vantagem de material, trocar peças', '// simplifica e deixa a vantagem mais clara.'] },
        ],
      },
    ],
  },
  {
    id: 'evolucao', title: 'Como evoluir', desc: 'O caminho até ser um jogador forte.',
    lessons: [
      {
        id: 'treino', title: 'Plano de treino', sub: 'o que fazer todo dia', icon: 'chart',
        steps: [
          { t: 'text', say: ['> rotina sugerida (30–45 min/dia):', '1. *10–15 puzzles* (táticas = Elo rápido)', '2. *1 partida* com tempo para pensar', '3. *analise* a partida com o Clawd', '4. revise *seus erros* (repetição espaçada)', '5. 1 aula nova por semana'], text: 'Até uns 1500 de Elo, quase todas as partidas são decididas por táticas e peças penduradas. Por isso puzzles e a rotina anti-capivarada valem mais que decorar aberturas. Suba a escada dos bots: quando vencer um bot 2 vezes, passe para o próximo.' },
          { t: 'text', say: ['> marcos da trilha:', '// *Peão → Cavalo* (800): sem peças de graça', '// *Cavalo → Bispo* (1200): táticas de 2 lances', '// *Bispo → Torre* (1600): planos + finais', '// *Torre → Dama* (2000): cálculo profundo', '// *Dama → Rei* (2300): nível de mestre'] },
        ],
      },
    ],
  },
];

export const ALL_LESSONS: Lesson[] = CHAPTERS.flatMap((c) => c.lessons);
export const lessonById = (id: string) => ALL_LESSONS.find((l) => l.id === id);
export function nextLesson(done: Record<string, number>): Lesson | null {
  return ALL_LESSONS.find((l) => !done[l.id]) ?? null;
}
export function chapterOf(id: string) { return CHAPTERS.find((c) => c.lessons.some((l) => l.id === id)); }

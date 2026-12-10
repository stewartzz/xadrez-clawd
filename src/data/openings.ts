// Livro de aberturas (nomes em português). Usado para nomear a abertura da partida,
// marcar lances "de teoria" na análise e variar o jogo dos bots.
export interface Opening { name: string; moves: string }

export const OPENINGS: Opening[] = [
  { name: 'Abertura do Peão do Rei', moves: 'e4' },
  { name: 'Abertura do Peão da Dama', moves: 'd4' },
  { name: 'Abertura Inglesa', moves: 'c4' },
  { name: 'Abertura Réti', moves: 'Nf3' },
  { name: 'Abertura Bird', moves: 'f4' },
  { name: 'Abertura Larsen', moves: 'b3' },
  { name: 'Abertura Orangotango', moves: 'b4' },
  { name: 'Abertura Grob', moves: 'g4' },
  { name: 'Abertura Aberta (1.e4 e5)', moves: 'e4 e5' },
  { name: 'Abertura Italiana', moves: 'e4 e5 Nf3 Nc6 Bc4' },
  { name: 'Giuoco Piano', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5' },
  { name: 'Giuoco Pianissimo', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d3' },
  { name: 'Giuoco Piano (linha principal)', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 c3 Nf6 d4' },
  { name: 'Gambito Evans', moves: 'e4 e5 Nf3 Nc6 Bc4 Bc5 b4' },
  { name: 'Defesa dos Dois Cavalos', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6' },
  { name: 'Dois Cavalos: Ataque Fegatello', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Nxd5 Nxf7' },
  { name: 'Dois Cavalos: Variante Moderna', moves: 'e4 e5 Nf3 Nc6 Bc4 Nf6 Ng5 d5 exd5 Na5' },
  { name: 'Defesa Húngara', moves: 'e4 e5 Nf3 Nc6 Bc4 Be7' },
  { name: 'Abertura Espanhola (Ruy López)', moves: 'e4 e5 Nf3 Nc6 Bb5' },
  { name: 'Espanhola: Variante Morphy', moves: 'e4 e5 Nf3 Nc6 Bb5 a6' },
  { name: 'Espanhola Fechada', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7' },
  { name: 'Espanhola Aberta', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Nxe4' },
  { name: 'Espanhola: Variante das Trocas', moves: 'e4 e5 Nf3 Nc6 Bb5 a6 Bxc6' },
  { name: 'Espanhola: Defesa Berlinense', moves: 'e4 e5 Nf3 Nc6 Bb5 Nf6' },
  { name: 'Espanhola: Defesa Clássica', moves: 'e4 e5 Nf3 Nc6 Bb5 Bc5' },
  { name: 'Abertura Escocesa', moves: 'e4 e5 Nf3 Nc6 d4' },
  { name: 'Escocesa (linha principal)', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Nxd4' },
  { name: 'Gambito Escocês', moves: 'e4 e5 Nf3 Nc6 d4 exd4 Bc4' },
  { name: 'Abertura Ponziani', moves: 'e4 e5 Nf3 Nc6 c3' },
  { name: 'Abertura dos Quatro Cavalos', moves: 'e4 e5 Nf3 Nc6 Nc3 Nf6' },
  { name: 'Abertura dos Três Cavalos', moves: 'e4 e5 Nf3 Nc6 Nc3' },
  { name: 'Defesa Petrov', moves: 'e4 e5 Nf3 Nf6' },
  { name: 'Defesa Philidor', moves: 'e4 e5 Nf3 d6' },
  { name: 'Gambito Letão', moves: 'e4 e5 Nf3 f5' },
  { name: 'Abertura Vienense', moves: 'e4 e5 Nc3' },
  { name: 'Gambito do Rei', moves: 'e4 e5 f4' },
  { name: 'Gambito do Rei Aceito', moves: 'e4 e5 f4 exf4' },
  { name: 'Gambito do Rei Recusado', moves: 'e4 e5 f4 Bc5' },
  { name: 'Gambito Falkbeer', moves: 'e4 e5 f4 d5' },
  { name: 'Abertura do Centro', moves: 'e4 e5 d4 exd4 Qxd4' },
  { name: 'Gambito Dinamarquês', moves: 'e4 e5 d4 exd4 c3' },
  { name: 'Abertura do Bispo', moves: 'e4 e5 Bc4' },
  { name: 'Ataque Parham (dama cedo)', moves: 'e4 e5 Qh5' },
  { name: 'Tentativa de Mate do Pastor', moves: 'e4 e5 Bc4 Nc6 Qh5' },
  { name: 'Tentativa de Mate do Pastor', moves: 'e4 e5 Qh5 Nc6 Bc4' },
  { name: 'Defesa Siciliana', moves: 'e4 c5' },
  { name: 'Siciliana Aberta', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4' },
  { name: 'Siciliana Najdorf', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 a6' },
  { name: 'Siciliana Dragão', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 g6' },
  { name: 'Siciliana Clássica', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 Nc6' },
  { name: 'Siciliana Scheveningen', moves: 'e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6 Nc3 e6' },
  { name: 'Siciliana Sveshnikov', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 Nf6 Nc3 e5' },
  { name: 'Siciliana Acelerada (Dragão Acelerado)', moves: 'e4 c5 Nf3 Nc6 d4 cxd4 Nxd4 g6' },
  { name: 'Siciliana Taimanov', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 Nc6' },
  { name: 'Siciliana Kan', moves: 'e4 c5 Nf3 e6 d4 cxd4 Nxd4 a6' },
  { name: 'Siciliana Rossolimo', moves: 'e4 c5 Nf3 Nc6 Bb5' },
  { name: 'Siciliana Moscou', moves: 'e4 c5 Nf3 d6 Bb5+' },
  { name: 'Siciliana Alapin', moves: 'e4 c5 c3' },
  { name: 'Siciliana Fechada', moves: 'e4 c5 Nc3' },
  { name: 'Gambito Smith-Morra', moves: 'e4 c5 d4 cxd4 c3' },
  { name: 'Defesa Francesa', moves: 'e4 e6' },
  { name: 'Francesa: Variante do Avanço', moves: 'e4 e6 d4 d5 e5' },
  { name: 'Francesa: Variante das Trocas', moves: 'e4 e6 d4 d5 exd5 exd5' },
  { name: 'Francesa Tarrasch', moves: 'e4 e6 d4 d5 Nd2' },
  { name: 'Francesa Winawer', moves: 'e4 e6 d4 d5 Nc3 Bb4' },
  { name: 'Francesa Clássica', moves: 'e4 e6 d4 d5 Nc3 Nf6' },
  { name: 'Francesa Rubinstein', moves: 'e4 e6 d4 d5 Nc3 dxe4' },
  { name: 'Defesa Caro-Kann', moves: 'e4 c6' },
  { name: 'Caro-Kann: Variante do Avanço', moves: 'e4 c6 d4 d5 e5' },
  { name: 'Caro-Kann Clássica', moves: 'e4 c6 d4 d5 Nc3 dxe4 Nxe4 Bf5' },
  { name: 'Caro-Kann: Variante das Trocas', moves: 'e4 c6 d4 d5 exd5 cxd5' },
  { name: 'Caro-Kann: Ataque Panov', moves: 'e4 c6 d4 d5 exd5 cxd5 c4' },
  { name: 'Caro-Kann: Dois Cavalos', moves: 'e4 c6 Nc3 d5 Nf3' },
  { name: 'Defesa Escandinava', moves: 'e4 d5' },
  { name: 'Escandinava (linha principal)', moves: 'e4 d5 exd5 Qxd5 Nc3 Qa5' },
  { name: 'Escandinava Moderna', moves: 'e4 d5 exd5 Nf6' },
  { name: 'Defesa Alekhine', moves: 'e4 Nf6' },
  { name: 'Defesa Pirc', moves: 'e4 d6 d4 Nf6 Nc3 g6' },
  { name: 'Defesa Moderna', moves: 'e4 g6' },
  { name: 'Defesa Nimzowitsch', moves: 'e4 Nc6' },
  { name: 'Defesa Owen', moves: 'e4 b6' },
  { name: 'Gambito da Dama', moves: 'd4 d5 c4' },
  { name: 'Gambito da Dama Aceito', moves: 'd4 d5 c4 dxc4' },
  { name: 'Gambito da Dama Recusado', moves: 'd4 d5 c4 e6' },
  { name: 'GDR: Variante Ortodoxa', moves: 'd4 d5 c4 e6 Nc3 Nf6 Bg5 Be7' },
  { name: 'GDR: Variante das Trocas', moves: 'd4 d5 c4 e6 Nc3 Nf6 cxd5 exd5' },
  { name: 'Defesa Tarrasch', moves: 'd4 d5 c4 e6 Nc3 c5' },
  { name: 'Defesa Eslava', moves: 'd4 d5 c4 c6' },
  { name: 'Semi-Eslava', moves: 'd4 d5 c4 c6 Nf3 Nf6 Nc3 e6' },
  { name: 'Eslava: Variante das Trocas', moves: 'd4 d5 c4 c6 cxd5 cxd5' },
  { name: 'Contragambito Albin', moves: 'd4 d5 c4 e5' },
  { name: 'Defesa Chigorin', moves: 'd4 d5 c4 Nc6' },
  { name: 'Sistema Londres', moves: 'd4 d5 Bf4' },
  { name: 'Sistema Londres', moves: 'd4 d5 Nf3 Nf6 Bf4' },
  { name: 'Sistema Londres', moves: 'd4 Nf6 Bf4' },
  { name: 'Sistema Londres', moves: 'd4 Nf6 Nf3 d5 Bf4' },
  { name: 'Sistema Colle', moves: 'd4 d5 Nf3 Nf6 e3' },
  { name: 'Ataque Trompowsky', moves: 'd4 Nf6 Bg5' },
  { name: 'Ataque Jobava-Londres', moves: 'd4 d5 Nc3 Nf6 Bf4' },
  { name: 'Gambito Blackmar-Diemer', moves: 'd4 d5 e4' },
  { name: 'Defesa Índia', moves: 'd4 Nf6' },
  { name: 'Defesa Índia do Rei', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6' },
  { name: 'Índia do Rei: Clássica', moves: 'd4 Nf6 c4 g6 Nc3 Bg7 e4 d6 Nf3 O-O Be2 e5' },
  { name: 'Defesa Grünfeld', moves: 'd4 Nf6 c4 g6 Nc3 d5' },
  { name: 'Defesa Nimzo-Índia', moves: 'd4 Nf6 c4 e6 Nc3 Bb4' },
  { name: 'Defesa Índia da Dama', moves: 'd4 Nf6 c4 e6 Nf3 b6' },
  { name: 'Defesa Bogo-Índia', moves: 'd4 Nf6 c4 e6 Nf3 Bb4+' },
  { name: 'Abertura Catalã', moves: 'd4 Nf6 c4 e6 g3' },
  { name: 'Gambito Benko', moves: 'd4 Nf6 c4 c5 d5 b5' },
  { name: 'Defesa Benoni Moderna', moves: 'd4 Nf6 c4 c5 d5 e6' },
  { name: 'Gambito Budapeste', moves: 'd4 Nf6 c4 e5' },
  { name: 'Defesa Índia Antiga', moves: 'd4 Nf6 c4 d6' },
  { name: 'Defesa Holandesa', moves: 'd4 f5' },
  { name: 'Holandesa: Muro de Pedra', moves: 'd4 f5 c4 Nf6 g3 e6 Bg2 d5' },
  { name: 'Holandesa Leningrado', moves: 'd4 f5 c4 Nf6 g3 g6' },
  { name: 'Inglesa Simétrica', moves: 'c4 c5' },
  { name: 'Inglesa: Siciliana Invertida', moves: 'c4 e5' },
  { name: 'Inglesa: Anglo-Índia', moves: 'c4 Nf6' },
  { name: 'Réti: Ataque Índio do Rei', moves: 'Nf3 d5 g3' },
  { name: 'Abertura Zukertort', moves: 'Nf3 d5 d4' },
];

const SPLIT = OPENINGS.map((o) => ({ ...o, arr: o.moves.split(' ') }));

/** Nome da abertura (linha mais longa do livro que é prefixo dos lances). */
export function openingName(sans: string[]): string | null {
  let best: { name: string; len: number } | null = null;
  for (const o of SPLIT) {
    if (o.arr.length > sans.length) continue;
    if (o.arr.every((m, i) => stripCheck(m) === stripCheck(sans[i])) && (!best || o.arr.length > best.len)) best = { name: o.name, len: o.arr.length };
  }
  return best?.name ?? null;
}

/** Quantos lances iniciais são "de livro" (prefixo de alguma linha). */
export function bookDepth(sans: string[]): number {
  let n = 0;
  for (const o of SPLIT) {
    let i = 0;
    while (i < o.arr.length && i < sans.length && stripCheck(o.arr[i]) === stripCheck(sans[i])) i++;
    if (i > n) n = i;
  }
  return n;
}

const stripCheck = (s: string) => s.replace(/[+#!?]/g, '');

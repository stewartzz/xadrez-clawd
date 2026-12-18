// Escada de bots: cada um com Elo aproximado, personalidade e uma dica de como vencê-lo.
// Os nomes e personalidades são originais. A força vem do Stockfish enfraquecido (ver engine/botplay.ts).

import type { Skin2Id } from '../ui/skins2';
import type { Face } from '../tutor/persona';

export type Accessory = Skin2Id | 'none' | 'sprout' | 'bow' | 'cap' | 'glasses' | 'headband' | 'beret' | 'hat' | 'monocle' | 'tophat' | 'crown' | 'halo' | 'visor' | 'mustache' | 'gentleman' | 'mic'
  | 'sunglasses' | 'bowtie' | 'santa' | 'wizard' | 'grad' | 'headphones' | 'pirate' | 'viking' | 'chef';
export type Style = 'random' | 'checks' | 'aggressive' | 'solid' | 'tactical' | 'positional' | 'normal';

export interface Bot {
  id: string;
  name: string;
  elo: number;
  color: string; // cor do corpo do mascote
  acc: Accessory;
  style: Style;
  title?: string; // título de xadrez (MF, MI, GM...)
  bio: string;
  tip: string;
  hello: string; // fala no começo da partida
  win: string; // quando o bot ganha
  lose: string; // quando o bot perde
  face?: Face; // cara do mascote (os chefões da Jornada)
}

export const BOTS: Bot[] = [
  { id: 'pipoca', name: 'Pipoca', elo: 250, color: '#E8B04B', acc: 'sprout', style: 'random',
    bio: 'Acabou de aprender como as peças andam. Mexe em qualquer coisa que brilhe.',
    tip: 'Quase todo lance dele deixa alguma peça de graça. Antes de jogar, pergunte: "qual peça dele está sem defesa?"',
    hello: 'oi!! qual é o cavalo mesmo?', win: 'eu ganhei?? EBAAA', lose: 'boa! me ensina depois?' },
  { id: 'bolinha', name: 'Bolinha', elo: 400, color: '#E59A8C', acc: 'bow', style: 'random',
    bio: 'Adora empurrar os peões da borda e esquece do rei no meio do tabuleiro.',
    tip: 'Desenvolva cavalos e bispos rápido e mire no peão f7 (ou f2). O rei dela costuma ficar exposto.',
    hello: 'vamos jogar! eu gosto de peões', win: 'uau, ganhei!', lose: 'ah, foi por pouco... ou não' },
  { id: 'tico', name: 'Tico', elo: 550, color: '#D97757', acc: 'cap', style: 'checks',
    bio: 'Dá xeque sempre que pode, mesmo quando não ajuda em nada.',
    tip: 'Xeque não é ameaça de verdade se você tem uma boa defesa. Fique calmo, saia do xeque e cobre as peças que ele deixa soltas.',
    hello: 'xeque! ah não, ainda não começou', win: 'xeque... MATE!', lose: 'mas eu dei tantos xeques!' },
  { id: 'nina', name: 'Nina', elo: 700, color: '#9FB8A0', acc: 'glasses', style: 'normal',
    bio: 'Já sabe capturar peças soltas, mas às vezes esquece de proteger as dela.',
    tip: 'Ela pega tudo que você deixar sem defesa. Antes de cada lance, confira: a peça que eu movi fica protegida?',
    hello: 'li um livro de xadrez ontem', win: 'o livro funcionou!', lose: 'preciso ler o capítulo 2' },
  { id: 'caju', name: 'Caju', elo: 850, color: '#E07B39', acc: 'headband', style: 'aggressive',
    bio: 'Joga rápido e adora atacar cedo com a dama.',
    tip: 'Quando a dama dele sair cedo, desenvolva peças atacando ela: você ganha tempo enquanto ele foge.',
    hello: 'minha dama vai te pegar!', win: 'ataque é tudo!', lose: 'acho que saí com a dama cedo demais' },
  { id: 'bia', name: 'Dona Bia', elo: 1000, color: '#C9A7D8', acc: 'glasses', style: 'solid',
    bio: 'Joga sólido, sem pressa. Troca peças quando pode e não se arrisca.',
    tip: 'Ela raramente erra feio. Crie ameaças duplas (garfos!) e leve a partida pro final com vantagem.',
    hello: 'com calma se chega longe, querido', win: 'devagar e sempre', lose: 'muito bem jogado!' },
  { id: 'zeca', name: 'Zeca', elo: 1100, color: '#7FA6C9', acc: 'beret', style: 'tactical',
    bio: 'Ama um garfo de cavalo. Vê táticas de um lance, mas não as de dois.',
    tip: 'Cuidado com casas onde o cavalo dele ataca duas peças suas ao mesmo tempo. Proteja e contra-ataque.',
    hello: 'cavalos são as melhores peças', win: 'garfo! sempre o garfo', lose: 'não vi esse lance...' },
  { id: 'luma', name: 'Luma', elo: 1200, color: '#E6C35C', acc: 'bow', style: 'normal',
    bio: 'Desenvolve as peças direitinho e roca cedo. Erra quando a posição complica.',
    tip: 'Ela joga bem a abertura. Ganhe no meio-jogo: procure peças mal protegidas e crie mais de uma ameaça.',
    hello: 'centro, desenvolvimento, roque!', win: 'os princípios funcionam', lose: 'você jogou muito bem' },
  { id: 'beto', name: 'Prof. Beto', elo: 1300, color: '#B08D6E', acc: 'glasses', style: 'solid',
    bio: 'Professor de escola: explica tudo com paciência... e não perdoa peça solta.',
    tip: 'Ele pune qualquer peça pendurada. Faça a checagem antes de cada lance: xeques, capturas e ameaças dele.',
    hello: 'vamos ver o que você aprendeu', win: 'boa partida, revise os erros!', lose: 'parabéns, aluno!' },
  { id: 'rafa', name: 'Rafa', elo: 1400, color: '#D45D5D', acc: 'headband', style: 'aggressive',
    bio: 'Atacante nato: empurra peões contra o seu rei e sacrifica sem medo.',
    tip: 'Mantenha peças perto do seu rei e abra o centro: ataques de flanco se combatem com jogo no centro.',
    hello: 'seu rei não está seguro', win: 'o ataque passou!', lose: 'o sacrifício não deu certo...' },
  { id: 'iara', name: 'Iara', elo: 1500, color: '#5FA8A0', acc: 'hat', style: 'positional',
    bio: 'Paciente e posicional. Gosta de finais e de peões passados.',
    tip: 'Ela é forte no final. Se puder, decida a partida no meio-jogo com táticas; e estude finais de torre!',
    hello: 'peões são a alma do xadrez', win: 'o final é meu', lose: 'bela partida' },
  { id: 'gael', name: 'Gael', elo: 1600, color: '#8C7AE6', acc: 'visor', style: 'tactical',
    bio: 'Calcula combinações de 2 ou 3 lances. Adora sacrifícios no roque.',
    tip: 'Não deixe peças alinhadas com o seu rei ou dama: cravadas e espetos são a especialidade dele.',
    hello: 'calculando...', win: 'combinação concluída', lose: 'erro de cálculo detectado' },
  { id: 'kiko', name: 'Mestre Kiko', elo: 1750, color: '#C47A3D', acc: 'beret', style: 'normal',
    bio: 'Veterano de clube. Conhece muitas aberturas e raramente cai em armadilhas.',
    tip: 'Ele conhece a teoria. Jogue posições que você entende e procure planos claros.',
    hello: 'joguei essa abertura mil vezes', win: 'experiência conta', lose: 'você me surpreendeu!' },
  { id: 'valentina', name: 'Valentina', elo: 1900, color: '#E58FB0', acc: 'crown', style: 'aggressive',
    bio: 'Campeã estadual juvenil. Joga dinâmico e pune passividade.',
    tip: 'Não jogue passivo: mantenha a iniciativa, ameace sempre algo e cuide da segurança do rei.',
    hello: 'boa sorte, vai precisar', win: 'gg', lose: 'tá bom, você é bom mesmo' },
  { id: 'otavio', name: 'Dr. Otávio', elo: 2050, color: '#6F8FAF', acc: 'monocle', style: 'positional',
    bio: 'Estrategista frio. Melhora as peças devagar até você ficar sem lances bons.',
    tip: 'Ele aproveita cada fraqueza de peões. Evite peões isolados e dobrados sem necessidade.',
    hello: 'uma partida elegante, espero', win: 'xeque-mate, cientificamente', lose: 'fascinante' },
  { id: 'helena', name: 'Helena', elo: 2200, color: '#A5C46B', acc: 'glasses', style: 'tactical', title: 'MC',
    bio: 'Mestre Candidata. Tática afiada e finais precisos.',
    tip: 'Ela erra pouco. Busque posições complexas onde o cálculo dela pode falhar.',
    hello: 'que vença o melhor lance', win: 'bem lutado', lose: 'impressionante!' },
  { id: 'carmen', name: 'Carmen', elo: 2350, color: '#D9825B', acc: 'tophat', style: 'normal', title: 'MF',
    bio: 'Mestre FIDE. Repertório enorme e paciência de sobra.',
    tip: 'Para vencer uma Mestre FIDE você precisa jogar como uma: prepare bem as aberturas e não tenha pressa.',
    hello: 'estou pronta', win: 'boa partida', lose: 'parabéns, nível de mestre!' },
  { id: 'raposa', name: 'Raposa', elo: 2500, color: '#E0803F', acc: 'visor', style: 'tactical', title: 'MI',
    bio: 'Mestre Internacional. Arma armadilhas sutis e sempre tem um truque.',
    tip: 'Desconfie de peças "de graça". Ele adora iscas.',
    hello: 'hehe', win: 'caiu na armadilha!', lose: 'que esperteza, a sua' },
  { id: 'sol', name: 'Grã-Mestra Sol', elo: 2650, color: '#F2B84B', acc: 'halo', style: 'positional', title: 'GM',
    bio: 'Grande Mestra. Entende posições que motores levam anos para explicar.',
    tip: 'Cada lance importa. Use o modo treino e as dicas para aprender com ela.',
    hello: 'que seja uma partida bonita', win: 'obrigada pela partida', lose: 'você brilhou hoje' },
  { id: 'tita', name: 'Titã', elo: 2850, color: '#5E5A52', acc: 'crown', style: 'normal', title: 'GM',
    bio: 'Nível de campeão mundial. Quase não comete erros.',
    tip: 'Um empate contra ele já é uma conquista enorme.',
    hello: '...', win: 'previsível.', lose: 'impossível... e merecido' },
  { id: 'omega', name: 'Ômega', elo: 3100, color: '#141413', acc: 'halo', style: 'normal', title: 'IA',
    bio: 'O motor quase sem freio. Serve para medir a distância até o topo.',
    tip: 'Use para estudar: jogue no modo treino com dicas e veja como ele pune cada imprecisão.',
    hello: 'iniciando...', win: 'fim.', lose: 'erro 404: derrota não encontrada... encontrada.' },
];

/** Chefões que só aparecem na Jornada (fora da escada de bots). */
export const BOSS_BOTS: Bot[] = [
  { id: 'reibravo', name: 'Rei Bravo', elo: 2000, color: '#8E2424', acc: 'crown', face: 'angry', style: 'aggressive',
    bio: 'O dono do vulcão no topo do mapa. Grita, bufa e ataca o seu rei desde o primeiro lance.',
    tip: 'Ele ataca demais e às vezes esquece da defesa. Aguente o primeiro ataque com calma e contra-ataque no centro.',
    hello: 'QUEM OUSA SUBIR ATÉ O MEU TRONO?!', win: 'AJOELHA PRO REI!', lose: 'NÃO PODE SER... grrr... bem jogado.' },
];

export const botById = (id: string) => BOTS.find((b) => b.id === id) ?? BOSS_BOTS.find((b) => b.id === id) ?? BOTS[0];

/** Nível do jogador por Elo (a "trajetória"). */
export const RANKS = [
  { min: 0, name: 'Peão', piece: 'p', desc: 'Aprendendo as regras e a não deixar peças de graça.' },
  { min: 800, name: 'Cavalo', piece: 'n', desc: 'Já enxerga táticas simples: garfos, cravadas, mates rápidos.' },
  { min: 1200, name: 'Bispo', piece: 'b', desc: 'Joga aberturas com princípios e calcula 2–3 lances.' },
  { min: 1600, name: 'Torre', piece: 'r', desc: 'Planeja no meio-jogo e converte vantagens nos finais.' },
  { min: 2000, name: 'Dama', piece: 'q', desc: 'Nível de especialista: estratégia e cálculo profundos.' },
  { min: 2300, name: 'Rei', piece: 'k', desc: 'Nível de mestre.' },
] as const;
export const rankFor = (elo: number) => [...RANKS].reverse().find((r) => elo >= r.min) ?? RANKS[0];

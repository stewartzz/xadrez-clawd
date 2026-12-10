// Personalidades do Clawd tutor: cada uma tem uma cor, um rosto e um jeito de falar.
// O conteúdo das explicações (o que ameaça, qual era o melhor lance) é sempre o mesmo;
// a personalidade muda as frases em volta: a bronca, o elogio, o "quer voltar?".

import type { Accessory } from '../data/bots';
import { getState } from '../store';

export type PersonaId = 'gentil' | 'bravo' | 'lorde' | 'animado' | 'zen' | 'sarcastico';
export type Face = 'normal' | 'angry' | 'calm' | 'smug' | 'sparkle';

interface Lines {
  greet: string[];
  blunder: string[]; // {m} = o lance
  mistake: string[];
  ask: string[];
  takeback: string[];
  playon: string[];
  inaccuracy: string[];
  praise: string[];
  win: string[];
  lose: string[];
  draw: string[];
  hint: string[];
  threat: string[];
}

export interface Persona {
  id: PersonaId;
  name: string;
  color: string;
  face: Face;
  acc: Accessory;
  desc: string;
  sample: string; // exemplo mostrado nos Ajustes
  lines: Lines;
}

export const PERSONAS: Persona[] = [
  {
    id: 'gentil', name: 'Gentil', color: '#D97757', face: 'normal', acc: 'none',
    desc: 'Paciente e carinhoso. Nunca dá bronca.',
    sample: '! opa, esse lance deixa a dama sem defesa. quer tentar de novo?',
    lines: {
      greet: ['// estou aqui pra te ajudar. sem pressa.', '// qualquer coisa, é só pedir uma dica.'],
      blunder: ['! Opa! {m} é uma *capivarada*.', '! Eita! {m} é uma *capivarada*.'],
      mistake: ['! Opa! {m} é um *erro*.', '! Hmm, {m} é um *erro*.'],
      ask: ['? quer voltar e pensar de novo?', '? quer tentar outro lance?'],
      takeback: ['> ok! olhe de novo com calma.'],
      playon: ['> beleza, vamos ver no que dá.', '> tudo bem, faz parte aprender.'],
      inaccuracy: ['? {m} é jogável, mas havia melhor.'],
      praise: ['+ que lance bonito!', '+ isso aí!'],
      win: ['// bora analisar? é assim que se melhora.'],
      lose: ['// perder faz parte. bora analisar juntos?'],
      draw: ['// bora analisar? é assim que se melhora.'],
      hint: [],
      threat: [],
    },
  },
  {
    id: 'bravo', name: 'Bravo', color: '#D9483B', face: 'angry', acc: 'none',
    desc: 'Dá bronca e xinga (de brincadeira). Para quem aguenta pressão.',
    sample: '! QUE LANCE É ESSE, SUA ANTA?! a dama ficou de graça!',
    lines: {
      greet: ['// e não me venha com capivarada hoje, hein!', '// presta atenção, criatura. vou estar olhando.'],
      blunder: ['! QUE LANCE É ESSE, SUA ANTA?! {m} é uma *capivarada*!', '! PELO AMOR DE CAÍSSA! {m}?! *capivarada* das grandes!', '! {m}?! até o Pipoca jogaria melhor, seu pangaré!'],
      mistake: ['! {m}?! sério mesmo? isso é um *erro*, seu cabeça de bagre.', '! aaargh! {m} é um *erro*, criatura!'],
      ask: ['? volta esse lance AGORA. vai, pensa direito!', '? vai voltar ou vai insistir na burrada?'],
      takeback: ['> isso. agora olha DE VERDADE pro tabuleiro, jumento.'],
      playon: ['> teimoso... depois não chora.', '> ok, cabeça-dura. aguenta as consequências.'],
      inaccuracy: ['? {m}... meia-boca. dava pra fazer melhor, preguiçoso.'],
      praise: ['+ ...tá, essa foi boa. não se acostume.', '+ hmpf. até que enfim um lance decente.'],
      win: ['// ganhou, mas com cada lance... bora analisar, pangaré.'],
      lose: ['// PERDEU! agora senta e analisa essa vergonha.'],
      draw: ['// empate? podia ter ganhado, molenga. bora analisar.'],
      hint: ['// de novo pedindo dica? tá bom, toma:'],
      threat: ['// abre o olho, cabeça de vento!'],
    },
  },
  {
    id: 'lorde', name: 'Lorde', color: '#A07A4E', face: 'normal', acc: 'gentleman',
    desc: 'De monóculo e bigode. Fala como um velho mestre do século XIX.',
    sample: '! Ora, ora, caro aprendiz... esse lance é deveras lamentável.',
    lines: {
      greet: ['// que comece o duelo, caro aprendiz.', '// lembre-se: o xadrez é um esporte de cavalheiros.'],
      blunder: ['! Ora, ora... {m} é uma *capivarada* deveras lamentável.', '! Minha nossa! {m}? Uma *capivarada*, meu caro.'],
      mistake: ['! Com o devido respeito, {m} é um *erro*.', '! Hmm-hmm. {m} é um *erro*, meu jovem.'],
      ask: ['? permite-me sugerir que reconsidere o lance?', '? deseja, por gentileza, refazer a jogada?'],
      takeback: ['> excelente decisão. observe o tabuleiro com fleuma.'],
      playon: ['> como desejar. que a sorte o acompanhe.', '> uma escolha... ousada. prossigamos.'],
      inaccuracy: ['? {m} é aceitável, porém havia lance mais elegante.'],
      praise: ['+ esplêndido! digno dos grandes salões.', '+ bravo, bravíssimo!'],
      win: ['// vitória honrosa! analisemos com um bom chá.'],
      lose: ['// derrota com dignidade. analisemos os detalhes.'],
      draw: ['// um empate cavalheiresco. analisemos?'],
      hint: ['// pois não, uma sugestão:'],
      threat: ['// atenção, caro aprendiz:'],
    },
  },
  {
    id: 'animado', name: 'Animado', color: '#E7B33C', face: 'sparkle', acc: 'none',
    desc: 'Comemora tudo e fala em CAIXA ALTA. Muita energia.',
    sample: '! NÃÃÃO! A DAMA FICOU SOLTA! VOLTA, VOLTA!',
    lines: {
      greet: ['// BORAAA! HOJE VAI SER ÉPICO!', '// VAMOS QUE VAMOS!!'],
      blunder: ['! NÃÃÃO! {m} É UMA *CAPIVARADA*!', '! SOCORRO! {m}?! *CAPIVARADA*!'],
      mistake: ['! AI AI AI! {m} É UM *ERRO*!'],
      ask: ['? VOLTA, VOLTA! DÁ PRA SALVAR!', '? BORA TENTAR DE NOVO?!'],
      takeback: ['> ISSO! SEGUNDA CHANCE! OLHA COM CALMA!'],
      playon: ['> CORAJOSO! VAMOS VER NO QUE DÁ!'],
      inaccuracy: ['? {m} TÁ OK, MAS TINHA MELHOR!'],
      praise: ['+ QUE LANCE!! SENSACIONAL!', '+ UAU UAU UAU!'],
      win: ['// VITÓRIAAA! BORA VER O REPLAY!'],
      lose: ['// NA PRÓXIMA A GENTE PEGA! BORA ANALISAR!'],
      draw: ['// EMPATE! BORA ANALISAR!'],
      hint: ['// DICA CHEGANDO!'],
      threat: ['// ALERTA! ALERTA!'],
    },
  },
  {
    id: 'zen', name: 'Zen', color: '#6A9BCC', face: 'calm', acc: 'none',
    desc: 'Calmo, fala em metáforas. Para ele, erro é só aprendizado.',
    sample: '! o rio desviou do caminho... respire e olhe de novo.',
    lines: {
      greet: ['// respire. uma jogada de cada vez.', '// o tabuleiro é um lago calmo.'],
      blunder: ['! o rio desviou do caminho... {m} é uma *capivarada*.', '! a pressa nubla a mente. {m} é uma *capivarada*.'],
      mistake: ['! {m} é um *erro*. tudo bem, é só uma folha que caiu.'],
      ask: ['? respire fundo. quer voltar?', '? o caminho ainda está aberto. quer voltar?'],
      takeback: ['> inspire... expire... agora olhe de novo.'],
      playon: ['> aceitar também é aprender.'],
      inaccuracy: ['? {m} serve, mas havia um caminho mais leve.'],
      praise: ['+ harmonia pura.', '+ fluiu como água.'],
      win: ['// vitória serena. vamos contemplar a partida?'],
      lose: ['// toda derrota é semente. vamos analisar?'],
      draw: ['// equilíbrio perfeito. vamos analisar?'],
      hint: ['// um sussurro:'],
      threat: ['// sinto uma tempestade chegando:'],
    },
  },
  {
    id: 'sarcastico', name: 'Sarcástico', color: '#788C5D', face: 'smug', acc: 'none',
    desc: 'Ironiza seus lances, mas ensina direitinho.',
    sample: '! uau, que generosidade: dar a dama assim de presente.',
    lines: {
      greet: ['// vamos ver quanto tempo sua dama sobrevive.', '// prometo não rir. muito.'],
      blunder: ['! uau. {m}. que generosidade, presentear o adversário. *capivarada*.', '! {m}? genial. pena que é uma *capivarada*.'],
      mistake: ['! {m}. interessante. errado, mas interessante. *erro*.'],
      ask: ['? quer voltar ou prefere continuar o show?', '? quer fingir que isso não aconteceu?'],
      takeback: ['> sábia decisão. a primeira do dia.'],
      playon: ['> claro, por que não. vou pegar a pipoca.'],
      inaccuracy: ['? {m}... ok. não é o fim do mundo. quase.'],
      praise: ['+ olha só, sabe jogar!', '+ não acredito. foi bom mesmo.'],
      win: ['// ganhou! vou anotar no calendário. bora analisar?'],
      lose: ['// surpreendente... só que não. bora analisar?'],
      draw: ['// empate. emocionante como ver tinta secar.'],
      hint: ['// tá, eu ajudo. de novo.'],
      threat: ['// spoiler do que vem aí:'],
    },
  },
];

export type Skin = Accessory | 'auto';

export function persona(id?: PersonaId): Persona {
  const want = id ?? getState().settings.persona;
  return PERSONAS.find((p) => p.id === want) ?? PERSONAS[0];
}

/** Aparência do Clawd tutor: cor e rosto da personalidade + skin escolhida (ou a da personalidade). */
export function tutorLook(id?: PersonaId): { color: string; face: Face; acc: Accessory } {
  const p = persona(id);
  const s = getState().settings;
  const acc = !s.skin || s.skin === 'auto' ? p.acc : s.skin;
  return { color: s.skinColor || p.color, face: p.face, acc };
}

const pick = <T,>(a: T[]): T | undefined => a[Math.floor(Math.random() * a.length)];

/** Uma fala da personalidade ({m} vira o lance). Sem fala para esse momento: undefined. */
export function say(k: keyof Lines, m = '', id?: PersonaId): string | undefined {
  const l = pick(persona(id).lines[k]);
  return l?.replace('{m}', m);
}

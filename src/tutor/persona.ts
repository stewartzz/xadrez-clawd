// Personalidades do Clawd tutor: cada uma tem uma cor, um rosto e um jeito de falar.
// O conteúdo das explicações (o que ameaça, qual era o melhor lance) é sempre o mesmo;
// a personalidade muda as frases em volta: a bronca, o elogio, o "quer voltar?".

import type { Accessory } from '../data/bots';
import { getState } from '../store';
import { isUnlocked } from '../data/unlocks';

export type PersonaId = 'gentil' | 'bravo' | 'lorde' | 'animado' | 'zen' | 'sarcastico';
export type Face = 'normal' | 'angry' | 'calm' | 'smug' | 'sparkle';

/** Momentos em que o tutor fala. "huge" = lance catastrófico (perde muito ou leva mate). */
export interface Lines {
  greet: string[];
  inaccuracy: string[]; // {m} = o lance
  mistake: string[];
  blunder: string[];
  huge: string[];
  ask: string[];
  takeback: string[];
  playon: string[];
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
  /** versão com palavrão (só o Bravo; desligável nos Ajustes) */
  swear?: Partial<Lines>;
  /** xingamento pesado (só com palavrões ligados e o modo pesado ativado) */
  heavy?: Partial<Lines>;
}

export const PERSONAS: Persona[] = [
  {
    id: 'gentil', name: 'Gentil', color: '#D97757', face: 'normal', acc: 'none',
    desc: 'Paciente e carinhoso. Nunca dá bronca.',
    sample: '! opa, esse lance deixa a dama sem defesa. quer tentar de novo?',
    lines: {
      greet: ['// estou aqui pra te ajudar. sem pressa.', '// qualquer coisa, é só pedir uma dica.', '// vamos aprender juntos nessa partida.', '// jogue com calma, eu cuido do resto.', '// lembra: errar faz parte do caminho.'],
      inaccuracy: ['? {m} é jogável, mas havia melhor.', '? {m} tá ok! só tinha uma opção um pouquinho melhor.', '? {m} funciona, mas dava pra apertar mais.'],
      mistake: ['! Opa! {m} é um *erro*.', '! Hmm, {m} é um *erro*.', '! Ih, {m} é um *erro*. acontece!', '! Calma: {m} é um *erro*, mas dá pra entender por quê.'],
      blunder: ['! Opa! {m} é uma *capivarada*.', '! Eita! {m} é uma *capivarada*.', '! Ai, ai... {m} é uma *capivarada*.', '! Cuidado! {m} é uma *capivarada*.'],
      huge: ['! Ihh, {m} é uma *capivarada* das grandes.', '! Ops! {m} entrega muita coisa. *capivarada*.'],
      ask: ['? quer voltar e pensar de novo?', '? quer tentar outro lance?', '? que tal voltar e olhar com calma?', '? bora tentar de novo?'],
      takeback: ['> ok! olhe de novo com calma.', '> boa decisão! respira e olha o tabuleiro.', '> isso aí. segunda tentativa!'],
      playon: ['> beleza, vamos ver no que dá.', '> tudo bem, faz parte aprender.', '> combinado! vamos seguir.', '> ok! às vezes a gente aprende jogando.'],
      praise: ['+ que lance bonito!', '+ isso aí!', '+ mandou bem demais!', '+ adorei esse lance!', '+ tá ficando bom nisso, hein?', '+ caprichou!'],
      win: ['// bora analisar? é assim que se melhora.', '// parabéns! vamos ver os melhores momentos?', '// que orgulho! bora rever a partida?'],
      lose: ['// perder faz parte. bora analisar juntos?', '// tudo bem! cada derrota ensina algo. vamos ver?', '// foi uma boa luta. vamos achar onde melhorar?'],
      draw: ['// bora analisar? é assim que se melhora.', '// empate justo! vamos rever?'],
      hint: [],
      threat: ['// atenção a isto:'],
    },
  },
  {
    id: 'bravo', name: 'Bravo', color: '#D9483B', face: 'angry', acc: 'none',
    desc: 'Dá bronca e xinga. Quanto pior o lance, pior o xingamento.',
    sample: '! QUE LANCE É ESSE, SUA ANTA DE CHAPÉU?! a dama ficou de graça!',
    lines: {
      greet: ['// e não me venha com capivarada hoje, hein!', '// presta atenção, criatura. vou estar olhando.', '// se entregar a dama de novo eu desligo o tabuleiro.', '// senta direito e joga sério, ô projeto de enxadrista.', '// hoje eu quero ver neurônio trabalhando.'],
      inaccuracy: ['? {m}... meia-boca. dava pra fazer melhor, preguiçoso.', '? {m}? morno igual café de rodoviária.', '? {m}. não é crime, mas também não é lance de gente.', '? {m}... jogando no modo economia de cérebro?'],
      mistake: ['! {m}?! sério? isso é um *erro*, seu cabeça de bagre.', '! aaargh! {m} é um *erro*, criatura!', '! {m}?! quem te ensinou isso, um pombo?', '! {m}. *erro*. teu bispo tem mais visão que você.', '! {m}?! você joga de olho fechado, minhoca de tabuleiro?'],
      blunder: ['! QUE LANCE É ESSE, SUA ANTA DE CHAPÉU?! {m} é uma *capivarada*!', '! PELO AMOR DE CAÍSSA! {m}?! *capivarada* das grandes!', '! {m}?! até o Pipoca jogaria melhor, seu pangaré!', '! {m}?! cérebro de ameba com Wi-Fi fraco! *capivarada*!', '! {m}?! você tem o QI de um peão dobrado! *capivarada*!', '! MAS QUE ASNEIRA! {m} é uma *capivarada*, sua mula manca!'],
      huge: ['! NÃO ACREDITO! {m}?! isso foi um CRIME contra o xadrez, sua lesma!', '! {m}?! eu vou chamar a polícia do xadrez, seu vândalo!', '! {m}?! você não joga xadrez, você joga DOMINÓ com as peças!'],
      ask: ['? volta esse lance AGORA. vai, pensa direito!', '? vai voltar ou vai insistir na burrada?', '? volta logo antes que eu tenha um troço.', '? quer voltar ou quer passar vergonha?'],
      takeback: ['> isso. agora olha DE VERDADE pro tabuleiro, jumento.', '> vai, liga o cérebro dessa vez.', '> segunda chance. não desperdiça, capivara.'],
      playon: ['> teimoso... depois não chora.', '> ok, cabeça-dura. aguenta as consequências.', '> tá bom, sabichão. quero ver.', '> vai fundo no abismo, então.'],
      praise: ['+ ...tá, essa foi boa. não se acostume.', '+ hmpf. até que enfim um lance decente.', '+ olha só, o neurônio acordou.', '+ ok... dessa vez eu não vou xingar.', '+ isso! viu como não dói pensar?'],
      win: ['// ganhou, mas com cada lance... bora analisar, pangaré.', '// venceu. por sorte, mas venceu. vai analisar.', '// ok, ganhou. não vai ficar se achando.'],
      lose: ['// PERDEU! agora senta e analisa essa vergonha.', '// derrota merecida. bora ver onde você se enrolou, anta.', '// perdeu pra um robô de Elo baixo. reflita.'],
      draw: ['// empate? podia ter ganhado, molenga. bora analisar.', '// empatou. que emoção... de lesma.'],
      hint: ['// de novo pedindo dica? tá bom, toma:', '// tá perdido, né? olha aqui:', '// vou soletrar pra você:'],
      threat: ['// abre o olho, cabeça de vento!', '// tá vendo isso aqui, ô distraído?', '// ACORDA!'],
    },
    swear: {
      mistake: ['! {m}?! porra, isso é um *erro*, cabeça de bagre!', '! caramba, {m}?! que merda de lance. *erro*.', '! {m}?! puta merda, você enxerga o tabuleiro ou só sente?'],
      blunder: ['! PUTA QUE PARIU! {m}?! *capivarada*, sua anta de chapéu!', '! CARALHO, {m}?! que lance de merda! *capivarada*!', '! {m}?! PORRA! até um pombo jogaria melhor! *capivarada*!', '! {m}?! cacete, cérebro de ameba! *capivarada* braba!', '! MERDA! {m}?! você tem o QI de um peão dobrado!'],
      huge: ['! PUTA QUE PARIU, CARALHO! {m}?! isso foi um ASSASSINATO do xadrez!', '! {m}?! PQP! vai jogar dominó, que xadrez não é pra você, seu filho de uma peça perdida!', '! CACETE! {m}?! eu desisto de você, sua capivara com diploma falso!', '! {m}?! MAS QUE PORRA FOI ESSA?! nem o Pipoca faz uma merda dessas!'],
      ask: ['? volta essa porra AGORA!', '? vai voltar ou vai continuar fazendo merda?', '? volta logo, caralho!'],
      lose: ['// PERDEU, PORRA! agora analisa essa merda.', '// tomou uma surra, hein? puta vergonha. bora analisar.', '// perdeu de novo, caralho. senta e estuda.'],
      playon: ['> foda-se, então. depois não chora.', '> teimoso pra caralho. vai fundo.'],
    },
    heavy: {
      greet: ['// senta aí, seu burro. hoje eu não quero ver merda no tabuleiro.', '// se entregar a dama de novo, seu fdp, eu desligo essa porra.', '// liga o cérebro, acéfalo. eu tô de olho em cada lance.'],
      inaccuracy: ['? {m}? porra velho, isso é lance de quem tá dormindo.', '? {m}... meia-boca pra caralho. acorda, seu lerdo.', '? {m}? tá jogando com o cotovelo, seu burro?', '? {m}. não é crime, mas é burro pra caralho.'],
      mistake: ['! {m}?! ô seu burro, isso é um *erro*!', '! porra velho, olha o que tu fez: {m}. *erro*!', '! {m}?! parece um animal jogando, caralho! *erro*!', '! {m}?! tu é cego, seu fdp? *erro* na tua cara!', '! {m}?! caralho, que lance de jumento. *erro*.', '! MEU DEUS irmão, {m}?! isso é um *erro*, seu acéfalo!'],
      blunder: ['! MEU DEUS IRMÃO, {m}?! tu é um ACÉFALO! *capivarada*!', '! {m}?! Ô SEU FDP, TU TÁ CEGO?! *capivarada*!', '! PORRA VELHO, OLHA O QUE TU FEZ! {m} é uma *capivarada*!', '! {m}?! parece um ANIMAL jogando! uma galinha bicando o tabuleiro jogava melhor, caralho!', '! {m}?! seu burro do caralho! *capivarada* ridícula!', '! PUTA QUE PARIU, {m}?! tu tem merda na cabeça? *capivarada*!'],
      huge: ['! {m}?! MEU DEUS DO CÉU, SEU ACÉFALO DO CARALHO! isso foi um CRIME!', '! PUTA QUE PARIU, SEU FDP! {m}?! tu é cego, burro ou os dois?!', '! {m}?! PORRA VELHO! tu joga igual um animal batendo a cabeça no tabuleiro!', '! {m}?! VAI TOMAR NO CU! que lance de merda foi esse, seu jumento?!', '! {m}?! CARALHO, IRMÃO! eu vou jogar esse tabuleiro pela janela, seu acéfalo!'],
      ask: ['? volta essa merda AGORA, seu burro!', '? volta logo, caralho, antes que eu jogue o tabuleiro pela janela!', '? vai voltar ou vai continuar sendo acéfalo?', '? tá cego, porra? volta esse lance!'],
      takeback: ['> isso, porra. agora olha DIREITO, seu cego.', '> segunda chance, seu fdp. não caga de novo.', '> volta e pensa, acéfalo. usa o neurônio que sobrou.'],
      playon: ['> foda-se, seu teimoso do caralho. depois não chora.', '> vai, burro. vai fundo na merda.', '> beleza, acéfalo. quero ver tu sair dessa.'],
      praise: ['+ porra, finalmente um lance de gente. não se acostuma.', '+ caralho, o acéfalo pensou! milagre!', '+ olha só, seu burro... esse foi bom pra caralho.'],
      win: ['// ganhou, porra. mas jogou igual um animal em metade dos lances. analisa.', '// venceu, seu sortudo do caralho. bora ver os erros.'],
      lose: ['// PERDEU, SEU BURRO! analisa essa merda agora.', '// tomou um pau, hein, acéfalo? senta e estuda, porra.', '// perdeu jogando igual um animal. bora analisar essa vergonha do caralho.'],
      draw: ['// empate, caralho? tava ganho, seu molenga. analisa essa merda.', '// empatou, seu fdp. dava pra ganhar e tu amarelou.'],
      hint: ['// de novo, seu burro? toma essa porra de dica:', '// tá cego, né? olha aqui, caralho:', '// vou desenhar pra tu, acéfalo:'],
      threat: ['// ABRE O OLHO, SEU CEGO DO CARALHO!', '// tá vendo isso aqui, ô acéfalo?', '// ACORDA, PORRA!'],
    },
  },
  {
    id: 'lorde', name: 'Lorde', color: '#A07A4E', face: 'normal', acc: 'gentleman',
    desc: 'De monóculo e bigode. Fala como um velho mestre do século XIX.',
    sample: '! Ora, ora, caro aprendiz... esse lance é deveras lamentável.',
    lines: {
      greet: ['// que comece o duelo, caro aprendiz.', '// lembre-se: o xadrez é um esporte de cavalheiros.', '// ajeite a postura. vamos ao embate.', '// sirva-se de um chá e pense antes de mover.'],
      inaccuracy: ['? {m} é aceitável, porém havia lance mais elegante.', '? {m}? passável. um mestre faria melhor.', '? {m}... carece de refinamento, meu caro.'],
      mistake: ['! Com o devido respeito, {m} é um *erro*.', '! Hmm-hmm. {m} é um *erro*, meu jovem.', '! {m}? Isto é um *erro* que nem meu mordomo cometeria.', '! Céus! {m} é um *erro*.'],
      blunder: ['! Ora, ora... {m} é uma *capivarada* deveras lamentável.', '! Minha nossa! {m}? Uma *capivarada*, meu caro.', '! {m}?! Meu monóculo quase caiu. *capivarada*.', '! Pelas barbas de Philidor! {m} é uma *capivarada*!'],
      huge: ['! {m}?! Isto é um ultraje! Uma *capivarada* digna de escândalo nos salões!', '! Desmaiei. {m} é a *capivarada* mais vergonhosa do século.'],
      ask: ['? permite-me sugerir que reconsidere o lance?', '? deseja, por gentileza, refazer a jogada?', '? não seria prudente retroceder, meu caro?'],
      takeback: ['> excelente decisão. observe o tabuleiro com fleuma.', '> sábio. um cavalheiro reconhece o próprio equívoco.'],
      playon: ['> como desejar. que a sorte o acompanhe.', '> uma escolha... ousada. prossigamos.', '> muito bem. que fique registrado nos anais.'],
      praise: ['+ esplêndido! digno dos grandes salões.', '+ bravo, bravíssimo!', '+ magnífico! Morphy aplaudiria.', '+ que requinte, meu caro!', '+ formidável. aceite meus cumprimentos.'],
      win: ['// vitória honrosa! analisemos com um bom chá.', '// triunfo merecido. revisemos os pormenores.'],
      lose: ['// derrota com dignidade. analisemos os detalhes.', '// até os grandes mestres perdem. estudemos.'],
      draw: ['// um empate cavalheiresco. analisemos?'],
      hint: ['// pois não, uma sugestão:', '// permita-me uma observação:'],
      threat: ['// atenção, caro aprendiz:', '// cuidado, há perigo à espreita:'],
    },
  },
  {
    id: 'animado', name: 'Animado', color: '#E7B33C', face: 'sparkle', acc: 'none',
    desc: 'Comemora tudo e fala em CAIXA ALTA. Muita energia.',
    sample: '! NÃÃÃO! A DAMA FICOU SOLTA! VOLTA, VOLTA!',
    lines: {
      greet: ['// BORAAA! HOJE VAI SER ÉPICO!', '// VAMOS QUE VAMOS!!', '// PARTIDAAA! TÔ PILHADO!', '// SEGURA QUE LÁ VEM XADREZ!'],
      inaccuracy: ['? {m} TÁ OK, MAS TINHA MELHOR!', '? {m}! QUASE! TINHA UM LANCE MAIS TOP!'],
      mistake: ['! AI AI AI! {m} É UM *ERRO*!', '! EITAAA! {m} É UM *ERRO*!', '! OPA OPA OPA! {m}?! *ERRO*!'],
      blunder: ['! NÃÃÃO! {m} É UMA *CAPIVARADA*!', '! SOCORRO! {m}?! *CAPIVARADA*!', '! MEU DEUS DO CÉU! {m}?! *CAPIVARADA*!'],
      huge: ['! AAAAAAAAH! {m}?! *CAPIVARADA* NÍVEL LENDÁRIO!', '! ALERTA VERMELHO! {m} É UMA *CAPIVARADA* GIGANTE!'],
      ask: ['? VOLTA, VOLTA! DÁ PRA SALVAR!', '? BORA TENTAR DE NOVO?!', '? REPLAY! BORA?!'],
      takeback: ['> ISSO! SEGUNDA CHANCE! OLHA COM CALMA!', '> VOLTOU! AGORA VAI!'],
      playon: ['> CORAJOSO! VAMOS VER NO QUE DÁ!', '> SEM MEDO! BORA!'],
      praise: ['+ QUE LANCE!! SENSACIONAL!', '+ UAU UAU UAU!', '+ GOLAÇO DE XADREZ!', '+ TÁ PEGANDO FOGO!', '+ LANCE DE CAMPEÃO!'],
      win: ['// VITÓRIAAA! BORA VER O REPLAY!', '// CAMPEÃÃÃO! BORA ANALISAR!'],
      lose: ['// NA PRÓXIMA A GENTE PEGA! BORA ANALISAR!', '// FOI QUASE! REVANCHE JÁ JÁ!'],
      draw: ['// EMPATE! BORA ANALISAR!'],
      hint: ['// DICA CHEGANDO!', '// SEGURA ESSA DICA!'],
      threat: ['// ALERTA! ALERTA!', '// PERIGO À VISTA!'],
    },
  },
  {
    id: 'zen', name: 'Zen', color: '#6A9BCC', face: 'calm', acc: 'none',
    desc: 'Calmo, fala em metáforas. Para ele, erro é só aprendizado.',
    sample: '! o rio desviou do caminho... respire e olhe de novo.',
    lines: {
      greet: ['// respire. uma jogada de cada vez.', '// o tabuleiro é um lago calmo.', '// mente vazia, olhos atentos.', '// que cada lance seja uma folha ao vento.'],
      inaccuracy: ['? {m} serve, mas havia um caminho mais leve.', '? {m}... o bambu podia ter dobrado mais.'],
      mistake: ['! {m} é um *erro*. tudo bem, é só uma folha que caiu.', '! a nuvem cobriu o sol: {m} é um *erro*.', '! {m}... a pedra afundou no lago. *erro*.'],
      blunder: ['! o rio desviou do caminho... {m} é uma *capivarada*.', '! a pressa nubla a mente. {m} é uma *capivarada*.', '! a tempestade passou por aqui: {m} é uma *capivarada*.'],
      huge: ['! o vulcão despertou. {m} é uma *capivarada* profunda.', '! até o monge mais calmo suspirou: {m}.'],
      ask: ['? respire fundo. quer voltar?', '? o caminho ainda está aberto. quer voltar?', '? o rio pode voltar ao leito. deseja?'],
      takeback: ['> inspire... expire... agora olhe de novo.', '> o vento mudou. observe.'],
      playon: ['> aceitar também é aprender.', '> que seja. o caminho ensina.'],
      praise: ['+ harmonia pura.', '+ fluiu como água.', '+ como a garça que pega o peixe.', '+ a flor de lótus se abriu.'],
      win: ['// vitória serena. vamos contemplar a partida?'],
      lose: ['// toda derrota é semente. vamos analisar?', '// a árvore cresce com a chuva. analisemos.'],
      draw: ['// equilíbrio perfeito. vamos analisar?'],
      hint: ['// um sussurro:', '// ouça o tabuleiro:'],
      threat: ['// sinto uma tempestade chegando:', '// há uma sombra no jardim:'],
    },
  },
  {
    id: 'sarcastico', name: 'Sarcástico', color: '#788C5D', face: 'smug', acc: 'none',
    desc: 'Ironiza seus lances, mas ensina direitinho.',
    sample: '! uau, que generosidade: dar a dama assim de presente.',
    lines: {
      greet: ['// vamos ver quanto tempo sua dama sobrevive.', '// prometo não rir. muito.', '// preparei a pipoca. pode começar.', '// que comece o espetáculo de comédia.'],
      inaccuracy: ['? {m}... ok. não é o fim do mundo. quase.', '? {m}. criativo. no mau sentido.'],
      mistake: ['! {m}. interessante. errado, mas interessante. *erro*.', '! {m}? ousado. ousadamente errado. *erro*.', '! parabéns, {m} é um *erro* de manual.'],
      blunder: ['! uau. {m}. que generosidade, presentear o adversário. *capivarada*.', '! {m}? genial. pena que é uma *capivarada*.', '! {m}. vou guardar pra mostrar nos meus stories. *capivarada*.', '! aplausos lentos para {m}. *capivarada*.'],
      huge: ['! {m}?! isso merece um troféu. de pior lance do ano.', '! {m}. nem se tentasse perder conseguiria tão bem.'],
      ask: ['? quer voltar ou prefere continuar o show?', '? quer fingir que isso não aconteceu?', '? vou fingir que não vi. volta?'],
      takeback: ['> sábia decisão. a primeira do dia.', '> uau, humildade. não esperava.'],
      playon: ['> claro, por que não. vou pegar a pipoca.', '> corajoso. ou distraído. veremos.'],
      praise: ['+ olha só, sabe jogar!', '+ não acredito. foi bom mesmo.', '+ quem é você e o que fez com o jogador de antes?', '+ anotei: o dia em que você acertou.'],
      win: ['// ganhou! vou anotar no calendário. bora analisar?', '// vitória! o bot deve estar de folga.'],
      lose: ['// surpreendente... só que não. bora analisar?', '// derrota. que plot twist inesperado.'],
      draw: ['// empate. emocionante como ver tinta secar.'],
      hint: ['// tá, eu ajudo. de novo.', '// dica grátis, porque sou bonzinho:'],
      threat: ['// spoiler do que vem aí:', '// só um detalhezinho:'],
    },
  },
];

export interface SavedSkin { acc: Accessory; color: string }

export function persona(id?: PersonaId): Persona {
  const want = id ?? getState().settings.persona;
  return PERSONAS.find((p) => p.id === want) ?? PERSONAS[0];
}

/** Skin salva para a personalidade (ou a de fábrica). */
export function savedSkin(id?: PersonaId): SavedSkin {
  const p = persona(id);
  const st = getState(), s = st.settings.skins?.[p.id];
  // skin da coleção nova ainda não conquistada: volta para a de fábrica
  const acc = s?.acc && isUnlocked(s.acc, st) ? s.acc : p.acc;
  return { acc, color: s?.color || p.color };
}

/** Aparência do Clawd tutor: rosto da personalidade + a skin salva para ela. */
export function tutorLook(id?: PersonaId): { color: string; face: Face; acc: Accessory } {
  const p = persona(id);
  const s = savedSkin(p.id);
  return { color: s.color, face: p.face, acc: s.acc };
}

const last = new Map<string, string>();
function pick(key: string, a: string[]): string | undefined {
  if (!a.length) return undefined;
  // evita repetir a mesma frase duas vezes seguidas
  let l = a[Math.floor(Math.random() * a.length)];
  if (a.length > 1 && last.get(key) === l) l = a[(a.indexOf(l) + 1) % a.length];
  last.set(key, l);
  return l;
}

/** Uma fala da personalidade ({m} vira o lance). Sem fala para esse momento: undefined. */
export function say(k: keyof Lines, m = '', id?: PersonaId): string | undefined {
  const p = persona(id);
  const st = getState().settings;
  const swear = p.swear && st.swears !== false ? p.swear[k] : undefined;
  const heavy = p.heavy && st.swears !== false && st.heavySwears ? p.heavy[k] : undefined;
  // modo pesado: quase sempre sem dó; palavrão normal: 60% das vezes (e sempre no lance catastrófico)
  const pool = heavy?.length && (k === 'huge' || Math.random() < 0.85) ? heavy
    : swear?.length && (k === 'huge' || Math.random() < 0.6) ? swear : p.lines[k];
  return pick(p.id + k, pool)?.replace('{m}', m);
}

/** Bronca proporcional ao tamanho do erro. */
export function mistakeLine(cls: 'blunder' | 'mistake', drop: number, matedSoon: boolean, m: string): string {
  const k: keyof Lines = cls === 'mistake' ? 'mistake' : drop >= 60 || matedSoon ? 'huge' : 'blunder';
  return say(k, m) ?? say('blunder', m)!;
}

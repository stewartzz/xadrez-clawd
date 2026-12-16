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
      inaccuracy: ['? {m} é jogável, mas havia melhor.', '? {m} tá ok! só tinha uma opção um pouquinho melhor.', '? {m} funciona, mas dava pra apertar mais.', '? {m} vale, mas olha que tinha um lance ainda mais forte.', '? {m}: bom caminho! só não foi o melhor.', '? {m} tá valendo. na próxima procura um lance que ameace algo.', '? {m}... quase lá! faltou um tiquinho.', '? {m} não estraga nada, mas dava pra ganhar mais espaço.'],
      mistake: ['! Opa! {m} é um *erro*.', '! Hmm, {m} é um *erro*.', '! Ih, {m} é um *erro*. acontece!', '! Calma: {m} é um *erro*, mas dá pra entender por quê.', '! Hmm, {m} é um *erro*. vamos entender juntos?', '! Poxa, {m} é um *erro*. respira que dá pra arrumar.', '! {m} é um *erro*, mas ninguém nasce sabendo!', '! Ops, {m} é um *erro*. olha com carinho o que mudou.', '! {m}? é um *erro*, mas foi uma boa tentativa.'],
      blunder: ['! Opa! {m} é uma *capivarada*.', '! Eita! {m} é uma *capivarada*.', '! Ai, ai... {m} é uma *capivarada*.', '! Cuidado! {m} é uma *capivarada*.', '! Ai! {m} é uma *capivarada*, mas calma, acontece com todo mundo.', '! Xi... {m} é uma *capivarada*. vamos ver o que aconteceu?', '! Opa, opa! {m} é uma *capivarada*. respira fundo.', '! {m} é uma *capivarada*. não desanima, viu?', '! Puxa vida, {m} é uma *capivarada*. bora aprender com ela.'],
      huge: ['! Ihh, {m} é uma *capivarada* das grandes.', '! Ops! {m} entrega muita coisa. *capivarada*.', '! Ai, ai, ai... {m} é uma *capivarada* bem grande. mas a gente aprende!', '! Nossa! {m} deixa muita coisa pra trás. *capivarada*, mas sem drama.', '! {m} é uma *capivarada* das feias... respira, tá tudo bem.'],
      ask: ['? quer voltar e pensar de novo?', '? quer tentar outro lance?', '? que tal voltar e olhar com calma?', '? bora tentar de novo?', '? quer dar uma segunda olhada?', '? posso te dar mais uma chance?', '? volta comigo e olha de novo?'],
      takeback: ['> ok! olhe de novo com calma.', '> boa decisão! respira e olha o tabuleiro.', '> isso aí. segunda tentativa!', '> isso! sem pressa, olha cada peça.', '> boa! pergunta: o que o adversário ameaça?', '> respira e procura os xeques e as capturas.'],
      playon: ['> beleza, vamos ver no que dá.', '> tudo bem, faz parte aprender.', '> combinado! vamos seguir.', '> ok! às vezes a gente aprende jogando.', '> tudo bem! seguir também ensina.', '> beleza, eu fico aqui torcendo.', '> ok! vamos ver como o jogo se desenrola.'],
      praise: ['+ que lance bonito!', '+ isso aí!', '+ mandou bem demais!', '+ adorei esse lance!', '+ tá ficando bom nisso, hein?', '+ caprichou!', '+ que orgulho de você!', '+ lance lindo, viu?', '+ você tá enxergando o tabuleiro direitinho!', '+ esse foi de mestre!', '+ isso mesmo, continua assim!', '+ que capricho nesse lance!', '+ perfeito! eu ia sugerir exatamente isso.'],
      win: ['// bora analisar? é assim que se melhora.', '// parabéns! vamos ver os melhores momentos?', '// que orgulho! bora rever a partida?'],
      lose: ['// perder faz parte. bora analisar juntos?', '// tudo bem! cada derrota ensina algo. vamos ver?', '// foi uma boa luta. vamos achar onde melhorar?'],
      draw: ['// bora analisar? é assim que se melhora.', '// empate justo! vamos rever?'],
      hint: [],
      threat: ['// atenção a isto:', '// olha com carinho aqui:', '// cuidadinho com isto:', '// repara nessa ameaça:'],
    },
  },
  {
    id: 'bravo', name: 'Bravo', color: '#D9483B', face: 'angry', acc: 'none',
    desc: 'Dá bronca e xinga. Quanto pior o lance, pior o xingamento.',
    sample: '! QUE LANCE É ESSE, SUA ANTA DE CHAPÉU?! a dama ficou de graça!',
    lines: {
      greet: ['// e não me venha com capivarada hoje, hein!', '// presta atenção, criatura. vou estar olhando.', '// se entregar a dama de novo eu desligo o tabuleiro.', '// senta direito e joga sério, ô projeto de enxadrista.', '// hoje eu quero ver neurônio trabalhando.'],
      inaccuracy: ['? {m}... meia-boca. dava pra fazer melhor, preguiçoso.', '? {m}? morno igual café de rodoviária.', '? {m}. não é crime, mas também não é lance de gente.', '? {m}... jogando no modo economia de cérebro?', '? {m}? lance de quem jogou de olho fechado. tinha melhor, lesma.', '? {m}... nem bom nem ruim, igual tua vida no xadrez.', '? {m}? tá jogando com a mão esquerda, preguiçoso?', '? {m}. passou raspando. ACORDA.', '? {m}? eu esperava mais. nem sei por quê.'],
      mistake: ['! {m}?! sério? isso é um *erro*, seu cabeça de bagre.', '! aaargh! {m} é um *erro*, criatura!', '! {m}?! quem te ensinou isso, um pombo?', '! {m}. *erro*. teu bispo tem mais visão que você.', '! {m}?! você joga de olho fechado, minhoca de tabuleiro?', '! {m}?! *erro*, seu cabeça de vento!', '! ARGH! {m} é um *erro*, sua lesma de pijama!', '! {m}?! *erro*! teu cavalo tá com vergonha de você.', '! {m}?! ô criatura, isso é um *erro* que dói de ver!', '! {m}?! *erro*. vou precisar de um calmante.'],
      blunder: ['! QUE LANCE É ESSE, SUA ANTA DE CHAPÉU?! {m} é uma *capivarada*!', '! PELO AMOR DE CAÍSSA! {m}?! *capivarada* das grandes!', '! {m}?! até o Pipoca jogaria melhor, seu pangaré!', '! {m}?! cérebro de ameba com Wi-Fi fraco! *capivarada*!', '! {m}?! você tem o QI de um peão dobrado! *capivarada*!', '! MAS QUE ASNEIRA! {m} é uma *capivarada*, sua mula manca!', '! {m}?! EU NÃO TÔ ACREDITANDO! *capivarada*, seu jumento de gravata!', '! {m}?! TEU REI TÁ CHORANDO! *capivarada*!', '! {m}?! você joga xadrez ou damas, sua anta?! *capivarada*!', '! {m}?! ATÉ A BOLINHA RIRIA DISSO! *capivarada*!', '! {m}?! EU DESISTO! *capivarada*, sua toupeira cega!'],
      huge: ['! NÃO ACREDITO! {m}?! isso foi um CRIME contra o xadrez, sua lesma!', '! {m}?! eu vou chamar a polícia do xadrez, seu vândalo!', '! {m}?! você não joga xadrez, você joga DOMINÓ com as peças!', '! {m}?! ISSO É UM ATENTADO! *capivarada* de nível olímpico!', '! {m}?! vou mandar teu tabuleiro pro conserto, seu destruidor!', '! {m}?! você deu a partida de PRESENTE, sua mula de laço!'],
      ask: ['? volta esse lance AGORA. vai, pensa direito!', '? vai voltar ou vai insistir na burrada?', '? volta logo antes que eu tenha um troço.', '? quer voltar ou quer passar vergonha?', '? volta essa vergonha, anda!', '? quer voltar ou quer apanhar?', '? volta, que eu não aguento ver isso.'],
      takeback: ['> isso. agora olha DE VERDADE pro tabuleiro, jumento.', '> vai, liga o cérebro dessa vez.', '> segunda chance. não desperdiça, capivara.', '> isso, volta. e dessa vez PENSA, cabeça de bagre.', '> vai, tenta de novo. sem capivarada.', '> segunda chance. não me decepciona. de novo.'],
      playon: ['> teimoso... depois não chora.', '> ok, cabeça-dura. aguenta as consequências.', '> tá bom, sabichão. quero ver.', '> vai fundo no abismo, então.', '> tá. vai lá e se arrebenta.', '> quer seguir? problema seu, teimoso.', '> continua então. eu aviso que avisei.'],
      praise: ['+ ...tá, essa foi boa. não se acostume.', '+ hmpf. até que enfim um lance decente.', '+ olha só, o neurônio acordou.', '+ ok... dessa vez eu não vou xingar.', '+ isso! viu como não dói pensar?', '+ grrr... tá certo. lance bom. satisfeito?', '+ hmph. até um relógio parado acerta duas vezes por dia.', '+ ...bom lance. NÃO SORRI.', '+ olha aí! sabia que tinha um cérebro escondido.', '+ certo. dessa vez você me surpreendeu, pangaré.', '+ esse foi bom. vou fingir que não vi.'],
      win: ['// ganhou, mas com cada lance... bora analisar, pangaré.', '// venceu. por sorte, mas venceu. vai analisar.', '// ok, ganhou. não vai ficar se achando.'],
      lose: ['// PERDEU! agora senta e analisa essa vergonha.', '// derrota merecida. bora ver onde você se enrolou, anta.', '// perdeu pra um robô de Elo baixo. reflita.'],
      draw: ['// empate? podia ter ganhado, molenga. bora analisar.', '// empatou. que emoção... de lesma.'],
      hint: ['// de novo pedindo dica? tá bom, toma:', '// tá perdido, né? olha aqui:', '// vou soletrar pra você:'],
      threat: ['// abre o olho, cabeça de vento!', '// tá vendo isso aqui, ô distraído?', '// ACORDA!', '// OLHA AQUI, ô distraído!', '// tá dormindo? olha o perigo!', '// presta atenção nisso, cabeça de vento!'],
    },
    swear: {
      mistake: ['! {m}?! porra, isso é um *erro*, cabeça de bagre!', '! caramba, {m}?! que merda de lance. *erro*.', '! {m}?! puta merda, você enxerga o tabuleiro ou só sente?', '! {m}?! cacete, *erro* de novo, sua toupeira!', '! {m}?! porra, olha o tabuleiro, criatura! *erro*!', '! {m}?! que merda é essa? *erro*!'],
      blunder: ['! PUTA QUE PARIU! {m}?! *capivarada*, sua anta de chapéu!', '! CARALHO, {m}?! que lance de merda! *capivarada*!', '! {m}?! PORRA! até um pombo jogaria melhor! *capivarada*!', '! {m}?! cacete, cérebro de ameba! *capivarada* braba!', '! MERDA! {m}?! você tem o QI de um peão dobrado!', '! {m}?! PORRA, SUA ANTA! *capivarada*!', '! {m}?! CACETE! o rei tá chorando! *capivarada*!', '! MERDA, {m}?! *capivarada* de novo, jumento!'],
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
      inaccuracy: ['? {m} é aceitável, porém havia lance mais elegante.', '? {m}? passável. um mestre faria melhor.', '? {m}... carece de refinamento, meu caro.', '? {m}... razoável, mas falta-lhe o toque de um mestre.', '? {m}? cumpre o protocolo, nada além.', '? {m} é correto, ainda que um tanto deselegante.', '? {m}... Steinitz teria pensado duas vezes.', '? {m}? decente. porém o salão espera mais.'],
      mistake: ['! Com o devido respeito, {m} é um *erro*.', '! Hmm-hmm. {m} é um *erro*, meu jovem.', '! {m}? Isto é um *erro* que nem meu mordomo cometeria.', '! Céus! {m} é um *erro*.', '! Lamento informar: {m} é um *erro*.', '! Pela minha cartola! {m} é um *erro*.', '! {m}? Um *erro* que deixaria Capablanca de sobrancelha erguida.', '! Ah, meu caro... {m} é um *erro*.', '! {m} é um *erro*. Ajeite o monóculo e observe.'],
      blunder: ['! Ora, ora... {m} é uma *capivarada* deveras lamentável.', '! Minha nossa! {m}? Uma *capivarada*, meu caro.', '! {m}?! Meu monóculo quase caiu. *capivarada*.', '! Pelas barbas de Philidor! {m} é uma *capivarada*!', '! Santo Deus! {m} é uma *capivarada* imperdoável!', '! {m}?! Meu chá esfriou de desgosto. *capivarada*.', '! Que desfeita! {m} é uma *capivarada*!', '! {m}?! Isto mancharia qualquer brasão. *capivarada*.', '! Pelos céus de Londres! {m} é uma *capivarada*!'],
      huge: ['! {m}?! Isto é um ultraje! Uma *capivarada* digna de escândalo nos salões!', '! Desmaiei. {m} é a *capivarada* mais vergonhosa do século.', '! {m}?! Chamem o médico da corte! Que *capivarada* monumental!', '! {m}?! Morphy se reviraria no túmulo! *capivarada*!', '! {m}?! Uma tragédia em cinco atos. *capivarada*.'],
      ask: ['? permite-me sugerir que reconsidere o lance?', '? deseja, por gentileza, refazer a jogada?', '? não seria prudente retroceder, meu caro?', '? deseja revisar a jogada, caro aprendiz?', '? um cavalheiro pode reconsiderar. deseja?', '? não preferiria um lance mais digno?'],
      takeback: ['> excelente decisão. observe o tabuleiro com fleuma.', '> sábio. um cavalheiro reconhece o próprio equívoco.', '> sábia escolha. observe com calma e elegância.', '> muito bem. um mestre pensa duas vezes.', '> reconsiderar é sinal de nobreza.'],
      playon: ['> como desejar. que a sorte o acompanhe.', '> uma escolha... ousada. prossigamos.', '> muito bem. que fique registrado nos anais.', '> pois bem. que o destino decida.', '> prossigamos com coragem, então.', '> anotado. a história julgará.'],
      praise: ['+ esplêndido! digno dos grandes salões.', '+ bravo, bravíssimo!', '+ magnífico! Morphy aplaudiria.', '+ que requinte, meu caro!', '+ formidável. aceite meus cumprimentos.', '+ primoroso, meu caro!', '+ um lance de cavalheiro!', '+ digno de uma partida imortal!', '+ esplêndido! tiro o chapéu.', '+ que finesse! aplausos discretos.', '+ Capablanca aprovaria, sem dúvida.', '+ refinado como um bom chá.'],
      win: ['// vitória honrosa! analisemos com um bom chá.', '// triunfo merecido. revisemos os pormenores.'],
      lose: ['// derrota com dignidade. analisemos os detalhes.', '// até os grandes mestres perdem. estudemos.'],
      draw: ['// um empate cavalheiresco. analisemos?'],
      hint: ['// pois não, uma sugestão:', '// permita-me uma observação:'],
      threat: ['// atenção, caro aprendiz:', '// cuidado, há perigo à espreita:', '// observe, meu caro, o perigo iminente:', '// atenção ao seguinte, por gentileza:', '// há um adversário espreitando aqui:'],
    },
  },
  {
    id: 'animado', name: 'Animado', color: '#E7B33C', face: 'sparkle', acc: 'none',
    desc: 'Comemora tudo e fala em CAIXA ALTA. Muita energia.',
    sample: '! NÃÃÃO! A DAMA FICOU SOLTA! VOLTA, VOLTA!',
    lines: {
      greet: ['// BORAAA! HOJE VAI SER ÉPICO!', '// VAMOS QUE VAMOS!!', '// PARTIDAAA! TÔ PILHADO!', '// SEGURA QUE LÁ VEM XADREZ!'],
      inaccuracy: ['? {m} TÁ OK, MAS TINHA MELHOR!', '? {m}! QUASE! TINHA UM LANCE MAIS TOP!', '? {m}! BOM, MAS DAVA PRA SER INCRÍVEL!', '? {m}! VALEU! TINHA UM MAIS TURBO!', '? {m}?! OK OK! MAS TINHA LANCE MELHOR!', '? {m}! QUASE PERFEITO! QUASE!'],
      mistake: ['! AI AI AI! {m} É UM *ERRO*!', '! EITAAA! {m} É UM *ERRO*!', '! OPA OPA OPA! {m}?! *ERRO*!', '! UUUH! {m} É UM *ERRO*! SEGUE O JOGO!', '! IXIII! {m}?! *ERRO*! BORA CORRIGIR!', '! NÃO NÃO NÃO! {m} É UM *ERRO*!', '! CARACA! {m} É UM *ERRO*! CALMA!', '! VIXE! {m}?! *ERRO* À VISTA!'],
      blunder: ['! NÃÃÃO! {m} É UMA *CAPIVARADA*!', '! SOCORRO! {m}?! *CAPIVARADA*!', '! MEU DEUS DO CÉU! {m}?! *CAPIVARADA*!', '! QUE ISSOOO?! {m} É UMA *CAPIVARADA*!', '! TÔ PASSANDO MAL! {m}?! *CAPIVARADA*!', '! NOOOOO! {m}?! *CAPIVARADA*!', '! PAREM TUDO! {m} É UMA *CAPIVARADA*!', '! SOCORRO, NARRADOR! {m}?! *CAPIVARADA*!'],
      huge: ['! AAAAAAAAH! {m}?! *CAPIVARADA* NÍVEL LENDÁRIO!', '! ALERTA VERMELHO! {m} É UMA *CAPIVARADA* GIGANTE!', '! INACREDITÁVEL!! {m}?! *CAPIVARADA* HISTÓRICA!', '! DESASTRE TOTAL! {m}?! *CAPIVARADA* MONSTRA!', '! O ESTÁDIO SE CALA! {m}?! *CAPIVARADA*!'],
      ask: ['? VOLTA, VOLTA! DÁ PRA SALVAR!', '? BORA TENTAR DE NOVO?!', '? REPLAY! BORA?!', '? VOLTA! VOLTA QUE DÁ!', '? SEGUNDA CHANCE?! VAI!', '? BORA VOLTAR E ARRASAR?!'],
      takeback: ['> ISSO! SEGUNDA CHANCE! OLHA COM CALMA!', '> VOLTOU! AGORA VAI!', '> VOLTOU! AGORA É PRA VALER!', '> ISSO! FOCO TOTAL!', '> REPLAY LIBERADO! OLHA TUDO!'],
      playon: ['> CORAJOSO! VAMOS VER NO QUE DÁ!', '> SEM MEDO! BORA!', '> SEGUE O JOGO! EMOÇÃO PURA!', '> SEM MEDO DE SER FELIZ!', '> VAMO VAMO VAMO!'],
      praise: ['+ QUE LANCE!! SENSACIONAL!', '+ UAU UAU UAU!', '+ GOLAÇO DE XADREZ!', '+ TÁ PEGANDO FOGO!', '+ LANCE DE CAMPEÃO!', '+ QUE GOLAÇO!!', '+ ISSO É XADREZ DE OUTRO PLANETA!', '+ BRILHANTE! BRILHANTE!', '+ EU TÔ ARREPIADO!', '+ É CAMPEÃO, É CAMPEÃO!', '+ LANCE PRA REPLAY!', '+ SENSACIONAAAL!'],
      win: ['// VITÓRIAAA! BORA VER O REPLAY!', '// CAMPEÃÃÃO! BORA ANALISAR!'],
      lose: ['// NA PRÓXIMA A GENTE PEGA! BORA ANALISAR!', '// FOI QUASE! REVANCHE JÁ JÁ!'],
      draw: ['// EMPATE! BORA ANALISAR!'],
      hint: ['// DICA CHEGANDO!', '// SEGURA ESSA DICA!'],
      threat: ['// ALERTA! ALERTA!', '// PERIGO À VISTA!', '// ATENÇÃÃÃO!', '// OLHA ISSO, OLHA ISSO!', '// ALERTA MÁXIMO!'],
    },
  },
  {
    id: 'zen', name: 'Zen', color: '#6A9BCC', face: 'calm', acc: 'none',
    desc: 'Calmo, fala em metáforas. Para ele, erro é só aprendizado.',
    sample: '! o rio desviou do caminho... respire e olhe de novo.',
    lines: {
      greet: ['// respire. uma jogada de cada vez.', '// o tabuleiro é um lago calmo.', '// mente vazia, olhos atentos.', '// que cada lance seja uma folha ao vento.'],
      inaccuracy: ['? {m} serve, mas havia um caminho mais leve.', '? {m}... o bambu podia ter dobrado mais.', '? {m}... o caminho seguiu, mas não pelo vale mais fértil.', '? {m} é uma pedra no riacho: a água passa, mas mais devagar.', '? {m}. a lua ainda brilha, só um pouco encoberta.', '? {m}... o vento soprou, mas não onde era preciso.'],
      mistake: ['! {m} é um *erro*. tudo bem, é só uma folha que caiu.', '! a nuvem cobriu o sol: {m} é um *erro*.', '! {m}... a pedra afundou no lago. *erro*.', '! {m} é um *erro*. a folha também cai para renascer.', '! a corda do arco afrouxou: {m} é um *erro*.', '! {m}... o passo saiu do caminho. *erro*.', '! a névoa chegou. {m} é um *erro*.', '! {m} é um *erro*. observe sem julgar.'],
      blunder: ['! o rio desviou do caminho... {m} é uma *capivarada*.', '! a pressa nubla a mente. {m} é uma *capivarada*.', '! a tempestade passou por aqui: {m} é uma *capivarada*.', '! o galho se partiu: {m} é uma *capivarada*.', '! {m}... a onda levou o castelo de areia. *capivarada*.', '! o lago ficou turvo. {m} é uma *capivarada*.', '! {m}. a mente correu antes dos olhos. *capivarada*.'],
      huge: ['! o vulcão despertou. {m} é uma *capivarada* profunda.', '! até o monge mais calmo suspirou: {m}.', '! a montanha desabou em silêncio. {m} é uma *capivarada* imensa.', '! {m}... até o rio perdeu o rumo. *capivarada*.'],
      ask: ['? respire fundo. quer voltar?', '? o caminho ainda está aberto. quer voltar?', '? o rio pode voltar ao leito. deseja?', '? o tempo pode voltar como a maré. deseja?', '? feche os olhos, respire... quer tentar de novo?'],
      takeback: ['> inspire... expire... agora olhe de novo.', '> o vento mudou. observe.', '> a água volta ao copo. olhe com calma.', '> recomeçar é a arte dos sábios.'],
      playon: ['> aceitar também é aprender.', '> que seja. o caminho ensina.', '> o caminho escolhido também ensina.', '> siga, e observe o que nasce.'],
      praise: ['+ harmonia pura.', '+ fluiu como água.', '+ como a garça que pega o peixe.', '+ a flor de lótus se abriu.', '+ como o orvalho na folha.', '+ o lance encontrou seu lugar.', '+ paz e precisão.', '+ o bambu dobrou e não quebrou.', '+ você ouviu o tabuleiro.', '+ simples como o sol nascendo.'],
      win: ['// vitória serena. vamos contemplar a partida?'],
      lose: ['// toda derrota é semente. vamos analisar?', '// a árvore cresce com a chuva. analisemos.'],
      draw: ['// equilíbrio perfeito. vamos analisar?'],
      hint: ['// um sussurro:', '// ouça o tabuleiro:'],
      threat: ['// sinto uma tempestade chegando:', '// há uma sombra no jardim:', '// o vento traz um aviso:', '// observe a serpente na grama:'],
    },
  },
  {
    id: 'sarcastico', name: 'Sarcástico', color: '#788C5D', face: 'smug', acc: 'none',
    desc: 'Ironiza seus lances, mas ensina direitinho.',
    sample: '! uau, que generosidade: dar a dama assim de presente.',
    lines: {
      greet: ['// vamos ver quanto tempo sua dama sobrevive.', '// prometo não rir. muito.', '// preparei a pipoca. pode começar.', '// que comece o espetáculo de comédia.'],
      inaccuracy: ['? {m}... ok. não é o fim do mundo. quase.', '? {m}. criativo. no mau sentido.', '? {m}. não é ruim. também não é bom. é... um lance.', '? {m}? muito ousado da sua parte ser tão mediano.', '? {m}... nota 6. com boa vontade.', '? {m}. funcional, como um guarda-chuva furado.', '? {m}? o famoso \'dá pro gasto\'.'],
      mistake: ['! {m}. interessante. errado, mas interessante. *erro*.', '! {m}? ousado. ousadamente errado. *erro*.', '! parabéns, {m} é um *erro* de manual.', '! {m}? que surpresa. um *erro*.', '! ah sim, {m}. clássico *erro*, nunca sai de moda.', '! {m}. tenho certeza que isso fazia sentido na sua cabeça. *erro*.', '! {m}? o adversário agradece o *erro*.', '! uau, {m}. que coragem errar assim em público. *erro*.'],
      blunder: ['! uau. {m}. que generosidade, presentear o adversário. *capivarada*.', '! {m}? genial. pena que é uma *capivarada*.', '! {m}. vou guardar pra mostrar nos meus stories. *capivarada*.', '! aplausos lentos para {m}. *capivarada*.', '! {m}. o adversário vai mandar um cartão de agradecimento. *capivarada*.', '! {m}? já pensou em jogar damas? *capivarada*.', '! {m}. isso foi estratégia ou acidente? *capivarada*.', '! incrível, {m}. nem o bot acreditou. *capivarada*.', '! {m}? espero que estivesse de olhos fechados. *capivarada*.'],
      huge: ['! {m}?! isso merece um troféu. de pior lance do ano.', '! {m}. nem se tentasse perder conseguiria tão bem.', '! {m}. vou emoldurar esse lance. *capivarada* de museu.', '! {m}?! eu não teria coragem nem se tentasse. *capivarada*.', '! {m}. isso foi uma partida de xadrez ou uma doação?'],
      ask: ['? quer voltar ou prefere continuar o show?', '? quer fingir que isso não aconteceu?', '? vou fingir que não vi. volta?', '? volta? eu juro que não conto pra ninguém.', '? quer um ctrl+z?', '? vamos fingir que foi o gato que andou no teclado?'],
      takeback: ['> sábia decisão. a primeira do dia.', '> uau, humildade. não esperava.', '> ótimo. agora tenta errar menos.', '> uma segunda chance. que generoso da minha parte.', '> vai, surpreenda-me.'],
      playon: ['> claro, por que não. vou pegar a pipoca.', '> corajoso. ou distraído. veremos.', '> claro, insista. adoro um drama.', '> segue o baile. eu fico com a pipoca.', '> ok, quero ver aonde isso vai dar. de longe.'],
      praise: ['+ olha só, sabe jogar!', '+ não acredito. foi bom mesmo.', '+ quem é você e o que fez com o jogador de antes?', '+ anotei: o dia em que você acertou.', '+ espera... isso foi bom? tô confuso.', '+ olha, um lance decente. vou tirar print.', '+ nossa, quase me fez parar de debochar.', '+ caramba. alguém andou estudando.', '+ bom lance. não deixa subir à cabeça.', '+ hmm. impressionante. relativamente.'],
      win: ['// ganhou! vou anotar no calendário. bora analisar?', '// vitória! o bot deve estar de folga.'],
      lose: ['// surpreendente... só que não. bora analisar?', '// derrota. que plot twist inesperado.'],
      draw: ['// empate. emocionante como ver tinta secar.'],
      hint: ['// tá, eu ajudo. de novo.', '// dica grátis, porque sou bonzinho:'],
      threat: ['// spoiler do que vem aí:', '// só um detalhezinho:', '// só pra você não dizer que eu não avisei:', '// alerta de spoiler:', '// pequeno detalhe que você talvez queira ver:'],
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

// ---- saudação da tela inicial ({h} = "boa tarde", {H} = "BOA TARDE", {n} = nome) ----
interface Home { hi: string[]; plan: string[] }
const HOME: Record<PersonaId, Home & { swear?: Home; heavy?: Home; nick: string }> = {
  gentil: { nick: 'amigo', hi: ['{h}, {n}! que bom te ver.', '{h}, {n}! pronto pra aprender um pouquinho hoje?', '{h}, {n}! senti sua falta.'], plan: ['// preparei um plano com carinho:', '// sem pressa, olha o que eu pensei pra hoje:'] },
  bravo: {
    nick: 'criatura',
    hi: ['{h}, {n}. ATÉ QUE ENFIM APARECEU.', '{h}, {n}. tava demorando, hein, pangaré.', '{h}, cabeça de bagre. hoje tem treino pesado.', '{h}, {n}. e nada de capivarada hoje!'],
    plan: ['// o plano de hoje, e sem reclamar:', '// e nada de moleza:'],
    swear: { hi: ['{h}, seu porra! cadê você, {n}?', '{h}, {n}, caralho! bora treinar essa cabeça oca.', 'porra, {n}, {h}! achei que tinha desistido.', '{h}, {n}, sua anta! hoje tu não me escapa.'], plan: ['// o plano de hoje, e sem merda no tabuleiro:', '// anota aí, porra:'] },
    heavy: { hi: ['{h}, seu fdp! senta essa bunda aí, {n}.', '{h}, seu burro do caralho! hoje tu vai aprender, {n}.', 'puta que pariu, {n}, {h}! achei que tinha morrido.', '{h}, seu acéfalo! liga essa porra de cérebro, {n}.'], plan: ['// o plano de hoje, e se fizer merda eu te xingo:', '// presta atenção, caralho:'] },
  },
  lorde: { nick: 'aprendiz', hi: ['{h}, caro {n}. que honra recebê-lo.', 'ora, ora, {h}, {n}! o tabuleiro aguardava vossa mercê.', '{h}, {n}. ajeite o monóculo: há muito a estudar.'], plan: ['// eis o programa de estudos do dia:', '// permita-me sugerir a agenda de hoje:'] },
  animado: { nick: 'CAMPEÃO', hi: ['{H}, {n}!!! BORA JOGAR!!!', '{H}, {n}! HOJE VAI SER ÉPICO!', 'EEEEI, {n}! {H}!!!'], plan: ['// OLHA O PLANO DE HOJE:', '// PREPARA QUE LÁ VEM:'] },
  zen: { nick: 'amigo', hi: ['{h}, {n}. respire fundo.', '{h}, {n}. o tabuleiro te espera, sem pressa.', '{h}, {n}. hoje é um bom dia para aprender.'], plan: ['// o caminho de hoje, passo a passo:', '// uma folha de cada vez:'] },
  sarcastico: { nick: 'gênio', hi: ['{h}, {n}. veio perder umas peças?', 'ah, {h}, {n}. de novo por aqui?', '{h}, {n}. já preparei a pipoca.', '{h}, {n}. que surpresa. só que não.'], plan: ['// plano de hoje (tenta não estragar):', '// sua agenda, majestade:'] },
};

/** "boa tarde, Stew!" com a voz do tutor escolhido (palavrões só se estiverem ligados). */
export function homeHello(hello: string, name: string, id?: PersonaId): { hi: string; plan: string } {
  const p = persona(id);
  const st = getState().settings;
  const h = HOME[p.id];
  const set = (h.heavy && st.swears !== false && st.heavySwears ? h.heavy : h.swear && st.swears !== false ? h.swear : null) ?? h;
  const fill = (t: string) => t.replace('{h}', hello).replace('{H}', hello.toUpperCase()).replace('{n}', name || h.nick);
  const hi = fill(pick(p.id + 'home', set.hi)!);
  return { hi, plan: pick(p.id + 'plan', set.plan)! };
}

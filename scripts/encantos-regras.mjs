/**
 * t20-hayd-itens | encantos-regras.mjs
 * Regras dos encantos de uso (Alado, Égide, Reanimador, Sanguessuga…), sem
 * nada do Foundry, para poderem ser testadas. Os encantos em si estão no
 * catálogo; aqui ficam custos, limites e decisões.
 */

import { normalizarNome } from "./regras.mjs";

const numero = v => Number(v) || 0;

/* ------------------------------------------------------------------ */
/* Encantos que se ligam e desligam (botão direito no item)           */
/* ------------------------------------------------------------------ */

/**
 * Enquanto está ligado, o encanto é um efeito na ficha do usuário: some o
 * efeito, acabou o uso (fim da cena, sustentação, item desequipado…).
 *   sustentada  1 PM por turno para manter
 *   cena        vale até o fim da cena
 *   rodadas     vale até o começo do próximo turno do usuário
 *   umaPorCena  um uso por cena
 *   primeiraRodada  acaba quando a rodada vira
 */
export const USOS = {
  polida: {
    nome: "Polida", custo: 0, rodadas: 1, primeiraRodada: true, acao: "",
    ligar: "ofuscar com o brilho", desligar: "encerrar o brilho", ativo: "+5 na Defesa",
    icone: "fa-solid fa-gem", img: "icons/magic/light/explosion-star-glow-yellow.webp",
    changes: [{ key: "system.attributes.defesa.bonus", value: "5" }],
    feito: "O reflexo da luz atrapalha os inimigos: +5 na Defesa na primeira rodada de combate."
  },
  alado: {
    nome: "Alado", custo: 2, sustentada: true, acao: "ação de movimento",
    ligar: "abrir as asas", desligar: "recolher as asas", ativo: "voo 12m",
    icone: "fa-solid fa-feather-pointed", img: "icons/magic/air/wind-swirl-gray-blue.webp",
    changes: [{ key: "system.attributes.movement.fly.base", value: "12", mode: 4 }],
    feito: "Asas emergem da armadura: deslocamento de voo 12m."
  },
  ancorada: {
    nome: "Ancorada", custo: 1, sustentada: true, acao: "ação de movimento",
    ligar: "escalar 12m", desligar: "soltar as garras", ativo: "escalada 12m",
    icone: "fa-solid fa-mountain", img: "icons/skills/movement/figure-running-gray.webp",
    changes: [{ key: "system.attributes.movement.climb.base", value: "12", mode: 4 }],
    feito: "A armadura se prende às superfícies: deslocamento de escalada 12m."
  },
  animado: {
    nome: "Animado", custo: 1, cena: true, acao: "ação de movimento",
    ligar: "soltar o escudo", desligar: "pegar o escudo", ativo: "escudo flutuando",
    icone: "fa-solid fa-shield-halved", img: "icons/magic/defensive/shield-barrier-blue.webp",
    changes: [],
    feito: "O escudo flutua ao redor até o fim da cena: a Defesa dele continua valendo e as mãos ficam livres."
  },
  ilusorio: {
    nome: "Ilusório", custo: 1, acao: "ação de movimento",
    ligar: "disfarçar de roupa comum", desligar: "revelar o item", ativo: "parece roupa comum",
    icone: "fa-solid fa-mask", img: "icons/magic/perception/silhouette-stealth-shadow.webp",
    changes: [],
    feito: "O item parece uma roupa comum e mantém todas as propriedades."
  },
  esmerico: {
    nome: "Esmérico", custo: 1, sustentada: true, acao: "",
    ligar: "proteger os aliados", desligar: "encerrar a proteção", ativo: "aliados protegidos",
    icone: "fa-solid fa-gem", img: "icons/magic/defensive/shield-barrier-glowing-triangle-green.webp",
    changes: [],
    feito: "Um campo de energia esverdeada envolve os aliados em alcance curto: redução de ácido 10 e resistência a veneno +5."
  },
  etereo: {
    nome: "Etéreo", custo: 3, rodadas: 1, umaPorCena: true, acao: "",
    ligar: "ficar incorpóreo", desligar: "voltar ao normal", ativo: "incorpóreo",
    icone: "fa-solid fa-ghost", img: "icons/magic/death/undead-ghost-strike-white.webp",
    changes: [],
    feito: "Incorpóreo por 1 rodada: só é afetado por efeitos mágicos ou por outras criaturas incorpóreas, atravessa objetos sólidos e tem Força nula.",
    aoAcabar: "Voltou ao normal. Se estiver dentro de um objeto sólido, é expelido e perde 1d12 PV a cada 1,5m."
  },
  caustica: {
    nome: "Cáustica", custo: 2, cena: true, acao: "ação de movimento",
    ligar: "gotejar ácido", desligar: "parar de gotejar ácido", ativo: "+1d4 de ácido nos ataques",
    icone: "fa-solid fa-flask", img: "icons/magic/acid/dissolve-drip-droplet-smoke.webp",
    // De uso: entra, já marcado, na janela de cada ataque.
    changes: [{ key: "dano", value: "1d4[acido]" }], sistema: { onuse: true, attack: true, self: false },
    feito: "O item goteja ácido: seus ataques causam +1d4 de ácido até o fim da cena."
  },
  incandescente: {
    nome: "Incandescente", custo: 2, cena: true, acao: "ação de movimento",
    ligar: "emitir labaredas", desligar: "apagar as labaredas", ativo: "labaredas",
    icone: "fa-solid fa-fire", img: "icons/magic/fire/barrier-wall-flame-ring-yellow.webp",
    changes: [], noTurno: { formula: "1d6", tipo: "fogo" },
    feito: "Labaredas até o fim da cena: no início de cada turno seu, criaturas adjacentes sofrem 1d6 de fogo."
  },
  relampejante: {
    nome: "Relampejante", custo: 2, cena: true, acao: "ação de movimento",
    ligar: "gerar arcos voltaicos", desligar: "desfazer os arcos voltaicos", ativo: "arcos voltaicos",
    icone: "fa-solid fa-bolt", img: "icons/magic/lightning/bolt-strike-blue.webp",
    changes: [], revide: { formula: "2d6", tipo: "eletricidade" },
    feito: "Arcos voltaicos até o fim da cena: quem o atacar corpo a corpo sofre 2d6 de eletricidade."
  }
};

/* ------------------------------------------------------------------ */
/* Encantos de usar na hora (botão direito no item)                   */
/* ------------------------------------------------------------------ */

/**
 * Cada `opcoes` é uma linha do menu. O PM é gasto no clique, sem janela.
 * `resistencia` e `atributo`: o teste pedido e o atributo da CD (vão no cartão).
 * `curto`: sem alvos marcados, mira nos inimigos em alcance curto.
 * `limite`: uma vez por rodada ou por cena (o módulo avisa no segundo uso).
 * `feito`: o que sai no chat. Só com ele, o encanto gasta o PM e avisa a mesa.
 * `levanta`: quem está com 0 PV ou menos volta para 1.
 * `pergunta`: o custo é `custo` vezes o número respondido; `preco` é o texto dele no menu.
 * `titulo`: complemento do nome na rolagem de dano. `{cd}` vira a CD de `atributo`.
 */
export const ACOES = {
  assustador: { custo: 2, opcoes: ["onda de medo"], icone: "fa-solid fa-skull", resistencia: "Vontade evita", atributo: ["car"], curto: true },
  hipnotico: { custo: 3, opcoes: ["luzes hipnóticas"], icone: "fa-solid fa-eye", resistencia: "Vontade evita", atributo: ["car"], curto: true },
  reluzente: { custo: 2, opcoes: ["clarão de luz"], icone: "fa-solid fa-sun", resistencia: "Reflexos evita", atributo: ["car"], curto: true },
  // O livro dá só a CD; o teste é escolha do Mestre.
  densa: { custo: 2, opcoes: ["pesar sobre os inimigos"], icone: "fa-solid fa-weight-hanging", resistencia: "", atributo: ["for", "des"], curto: true, limite: "rodada" },
  vortice: { custo: 1, opcoes: ["puxar uma criatura"], icone: "fa-solid fa-wind", resistencia: "Fortitude evita", atributo: ["for"] },
  ciclonica: { custo: 1, opcoes: ["rajada de vento"], icone: "fa-solid fa-wind", resistencia: "Fortitude evita", atributo: ["for", "des"], limite: "rodada" },
  cantante: { custo: 1, opcoes: ["inspirar aliados"], icone: "fa-solid fa-music" },
  gelido: { custo: 2, opcoes: ["cobrir-se de gelo"], icone: "fa-solid fa-snowflake", pvTemp: 10 },
  abissal: { custo: 1, opcoes: ["2d6 de ácido", "2d6 de fogo"], icone: "fa-solid fa-burst", dano: [["2d6", "acido"], ["2d6", "fogo"]], limite: "rodada" },
  pristino: { custo: 2, opcoes: ["remover condição"], icone: "fa-solid fa-hand-sparkles", remove: ["doente", "enjoado", "envenenado"] },
  flamejante: { custo: 2, opcoes: ["bola de fogo"], icone: "fa-solid fa-fire", dano: [["6d6", "fogo"]], limite: "rodada",
    atributo: ["for", "des"], titulo: "bola de fogo, Reflexos CD {cd} reduz à metade", soMarcados: true },
  replicante: { custo: 1, opcoes: ["devolver 2d6"], icone: "fa-solid fa-khanda", dano: [["2d6", ""]],
    titulo: "e o dano que você sofreu diminui no mesmo tanto" },
  astuto: { custo: 3, opcoes: ["detectar escondidos"], icone: "fa-solid fa-eye", limite: "rodada",
    feito: "Detecta a presença e a localização de todas as criaturas escondidas ou invisíveis em alcance curto." },
  zeloso: { custo: 1, opcoes: ["entrar na frente"], icone: "fa-solid fa-people-arrows", limite: "rodada",
    feito: "Entra na frente de um aliado adjacente e vira o alvo do ataque no lugar dele." },
  egide: { custo: 3, opcoes: ["ignorar um dano à distância"], icone: "fa-solid fa-shield", limite: "cena",
    feito: "Ignora o dano do ataque à distância que acabou de sofrer." },
  estigio: { custo: 5, opcoes: ["ficar com 1 PV"], icone: "fa-solid fa-heart-pulse", limite: "cena", levanta: true,
    feito: "Uma vez por cena, ao ser reduzido a 0 PV, fica com 1 PV." },
  resiliente: { custo: 1, opcoes: ["repetir a resistência"], icone: "fa-solid fa-rotate-left",
    feito: "Repete o teste de resistência contra o atordoamento, a paralisia ou a petrificação que está sofrendo. Se passar, o efeito acaba. Uma vez por efeito." },
  purificador: { custo: 2, opcoes: ["dar outra chance a um aliado"], icone: "fa-solid fa-hand-sparkles",
    feito: "Um aliado em alcance curto repete o teste de resistência contra o efeito de medo ou mental que está sofrendo. Se passar, o efeito acaba. Uma vez por efeito." },
  refletor: { custo: 1, opcoes: ["refletir a magia"], icone: "fa-solid fa-arrows-turn-to-dots", limite: "rodada",
    preco: "o PM da magia", pergunta: "Quantos PM a magia custou?",
    feito: "A magia volta contra quem a lançou, com a mesma CD e os mesmos efeitos." },
  reflexiva: { custo: 1, opcoes: ["refletir a magia"], icone: "fa-solid fa-arrows-turn-to-dots", limite: "rodada",
    preco: "1 PM por círculo", pergunta: "Qual é o círculo da magia?",
    feito: "A magia volta contra quem a lançou, com a mesma CD e os mesmos efeitos." },
  anulador: { custo: 3, opcoes: ["anular a magia"], icone: "fa-solid fa-ban", limite: "rodada",
    preco: "3 PM por círculo", pergunta: "Qual é o círculo da magia?", feito: "A magia é anulada." },
  nimbico: { custo: 1, opcoes: ["rolar dados de novo"], icone: "fa-solid fa-dice", preco: "1 PM por resultado par",
    pergunta: "Quantos dos dados rolados de novo deram par?", feito: "Rolou de novo dados da magia e perde 1 PM por resultado par." },
  pulverizante: { custo: 2, opcoes: ["desintegrar quem caiu"], icone: "fa-solid fa-burst",
    feito: "A criatura reduzida a 0 PV pela magia vira pó, com tudo o que carregava, exceto itens mágicos." },
  gargula: { custo: 2, opcoes: ["convocar a gárgula"], icone: "fa-solid fa-dragon", modelo: "gargula-combatente",
    feito: "Uma pequena gárgula luta ao seu lado como parceiro combatente iniciante até o fim da cena." },
  cuidadora: { custo: 2, opcoes: ["RD 10 contra um dano"], icone: "fa-solid fa-shield-halved", modelo: "cuidadora-rd", limite: "rodada",
    feito: "RD 10 contra o próximo dano sofrido." }
};

/** Encantos e melhorias com dano próprio, para rolar pela linha embaixo do item: [formula, tipo]. */
export const DANOS = {
  relampejante: [Object.values(USOS.relampejante.revide)],
  incandescente: [Object.values(USOS.incandescente.noTurno)],
  abissal: ACOES.abissal.dano,
  replicante: ACOES.replicante.dano,
  flamejante: ACOES.flamejante.dano,
  "espinhosa-armadura": [["@for", "perfuracao"]]
};

/** Com os ajustes do item por cima: [{ formula, tipo }]. */
export const danosCom = (key, ajustes) => (DANOS[key] ?? [])
  .map(([formula, tipo], i) => ({ formula: ajustes?.[i]?.formula || formula, tipo: ajustes?.[i]?.tipo ?? tipo }));

/** Resultados pares entre os dados de uma rolagem (Nímbico). */
export const dadosPares = rolagem => (rolagem?.dice ?? [])
  .flatMap(d => d.results ?? []).filter(r => r.active !== false && r.result % 2 === 0).length;

/** Linhas do menu e da aba: "Onda de medo (2 PM)". */
export const rotulosDaAcao = key => (ACOES[key]?.opcoes ?? [])
  .map(o => `${o} (${ACOES[key].preco ?? `${ACOES[key].custo} PM`})`);

/** CD de um encanto: 10 + metade do nível + atributo (o maior, se houver escolha); na ameaça, a dela. */
export function cdDoEncanto({ tipo, nivel, cd, atributos = {} }, quais = []) {
  if (tipo === "npc") return Number(cd) || 10;
  const valores = quais.map(a => Number(atributos[a]?.value) || 0);
  return 10 + Math.floor((Number(nivel) || 0) / 2) + (valores.length ? Math.max(...valores) : 0);
}

/* ------------------------------------------------------------------ */
/* Magias lançadas pelo item                                          */
/* ------------------------------------------------------------------ */

/** `atributo`: atributo da CD que o encanto pede (vazio: o da própria magia). */
export const MAGIAS = {
  fantasmagorico: { magia: "Manto de Sombras", atributo: "" },
  arboreo: { magia: "Controlar Plantas", atributo: "sab" },
  geomantico: { magia: "Controlar Terra", atributo: "car" },
  reanimador: { magia: "Curar Ferimentos", atributo: "sab" },
  luminescente: { magia: "Luz", atributo: "car" }
};

/** O que já ter na ficha muda o encanto (tipo do item e nome). */
export const CONHECE = {
  arboreo: { tipo: "magia", nome: "Controlar Plantas" },
  geomantico: { tipo: "magia", nome: "Controlar Terra" },
  reanimador: { tipo: "magia", nome: "Curar Ferimentos" },
  luminescente: { tipo: "magia", nome: "Luz" },
  embusteiro: { tipo: "poder", nome: "Magia Discreta" },
  inquisidor: { tipo: "poder", nome: "Devoto Fiel" },
  majestoso: { tipo: "poder", nome: "Magias" }
};

/** Algum destes itens ({ type, name }) tem o poder ou a magia pedida? */
export function conhece(itens, { tipo, nome }) {
  const alvo = normalizarNome(nome);
  return itens.some(i => {
    if (i.type !== tipo) return false;
    const n = normalizarNome(i.name);
    // "Devoto Fiel (Khalmyr)" vale; "Luz do Dia" não é a magia Luz.
    return n === alvo || n.startsWith(`${alvo} (`);
  });
}

const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";

/**
 * Id fixo da magia que um encanto põe na ficha. Sempre o mesmo para o mesmo
 * item: ao desequipar e equipar de novo, atalhos e barras continuam valendo.
 */
export function idDaMagia(itemId, key) {
  const texto = `${itemId}|${key}`;
  let saida = "";
  for (let i = 0; i < 16; i++) {
    let h = 2166136261 ^ (i * 16777619);
    for (const c of texto) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    saida += LETRAS[h % LETRAS.length];
  }
  return saida;
}

/**
 * O que falta criar e apagar para a ficha ter as magias dos encantos em uso.
 * @param {{itemId:string, key:string}[]} emUso      encantos ligados e equipados
 * @param {{type:string, name:string}[]} proprios    magias que o personagem já conhece
 * @param {{id:string}[]} existentes                 magias que vieram de encantos
 */
export function planoDeMagias(emUso, proprios, existentes) {
  const desejadas = new Map();
  const nomes = new Set();
  for (const { itemId, key } of emUso) {
    const def = MAGIAS[key];
    if (!def || nomes.has(def.magia)) continue;
    if (conhece(proprios, { tipo: "magia", nome: def.magia })) continue;
    nomes.add(def.magia);
    desejadas.set(idDaMagia(itemId, key), { itemId, key, ...def });
  }
  const tem = new Set(existentes.map(e => e.id));
  return {
    criar: [...desejadas].filter(([id]) => !tem.has(id)).map(([id, d]) => ({ id, ...d })),
    apagar: existentes.filter(e => !desejadas.has(e.id)).map(e => e.id)
  };
}

/* ------------------------------------------------------------------ */
/* Limites de uso                                                     */
/* ------------------------------------------------------------------ */

/** Marca da rodada atual; "" fora de combate (sem limite por rodada). */
export function chaveDaRodada(combate) {
  return combate?.id && numero(combate.round) > 0 ? `${combate.id}:${combate.round}` : "";
}

/** Marca da cena atual: o combate em curso ou, fora dele, o mapa aberto. */
export function chaveDaCena(combate, mapaId) {
  if (combate?.id && numero(combate.round) > 0) return `combate:${combate.id}`;
  return mapaId ? `mapa:${mapaId}` : "";
}

/** O uso desta rodada ou desta cena já foi gasto? */
export function jaUsado(marcada, atual) {
  return !!atual && marcada === atual;
}

/* ------------------------------------------------------------------ */
/* Linhas da janela de uso                                            */
/* ------------------------------------------------------------------ */

/** Tipos de dano que algum encanto de esotérico procura na magia. */
const ELEMENTOS = ["fogo", "frio", "eletricidade"];

/** Resumo de uma magia para decidir quais encantos oferecem algo. */
export function resumoDaMagia(sistema = {}) {
  const tipos = (sistema.rolls ?? []).flatMap(r => (r.parts ?? [])
    .map(p => (Array.isArray(p) ? p[1] : "")).filter(Boolean).map(t => [r.type, String(t)]));
  const cura = tipos.some(([, t]) => t.startsWith("cura"));
  const r = sistema.resistencia ?? {};
  return {
    divina: ["div", "uni"].includes(sistema.tipo),
    soDivina: sistema.tipo === "div",
    arcana: ["arc", "uni"].includes(sistema.tipo),
    cura,
    variavel: (sistema.rolls ?? []).some(x => (x.parts ?? []).some(p => /\dd\d/i.test(String(Array.isArray(p) ? p[0] : p)))),
    dano: !cura && (sistema.rolls ?? []).some(x => x.type === "dano" && x.parts?.length),
    ...Object.fromEntries(ELEMENTOS.map(e => [e, !cura && tipos.some(([, t]) => t === e)])),
    coneOuLinha: /(?<![a-zà-ú])(cone|linha)(?![a-zà-ú])/i.test(String(sistema.area ?? "")),
    resistencia: !!(String(r.txt ?? "").trim() || r.pericia)
  };
}

/** Magia que ajuda quem a recebe: cura ou, sem dano, dispensa resistência. */
export function magiaBenefica({ cura, dano, resistencia }) {
  return !!cura || (!dano && !resistencia);
}

/**
 * Uma linha da janela aparece? Já vem marcada?
 * @param {{se?:string[], marcar?:string[]}} linha  condições do catálogo
 * @param {object} contexto                         condição → bool
 */
export function linhaDaJanela(linha = {}, contexto = {}) {
  const todas = nomes => nomes.every(n => !!contexto[n]);
  const aparece = todas(linha.se ?? []);
  return { aparece, marcada: aparece && !!linha.marcar?.length && todas(linha.marcar) };
}

/** Perícia → encanto que ignora a penalidade de armadura nela. */
export const IGNORA_PENALIDADE = { acro: "acrobatico", furt: "sombrio" };

/* ------------------------------------------------------------------ */
/* Alcance                                                            */
/* ------------------------------------------------------------------ */

const ALCANCES = ["short", "medium", "long"];
const NOME_DO_ALCANCE = { short: "curto", medium: "médio", long: "longo" };

/** Próxima categoria de alcance, ou "" se não há (corpo a corpo, longo). */
export function alcanceMaisUm(alcance) {
  return ALCANCES[ALCANCES.indexOf(alcance) + 1] && ALCANCES.includes(alcance)
    ? ALCANCES[ALCANCES.indexOf(alcance) + 1] : "";
}

const ALCANCE = valor => ({ key: "alcance", value: valor, mode: 5 });

/** Efeitos que dependem da arma: Arremesso e o alcance da Caçadora. */
export function efeitosDeAlcance(key, sistema = {}) {
  const { proposito, alcance } = sistema;
  const arremessavel = ["arremesso", "corpo-a-corpo-arremesso"].includes(proposito);
  const aDistancia = arremessavel || proposito === "disparo";
  const maior = alcanceMaisUm(alcance);
  if (key === "arremesso" && !aDistancia) {
    return [{
      nome: "Arremessar", opcional: true,
      changes: [{ key: "pericia", value: "pont", mode: 5 }, ALCANCE("short")],
      desc: "Arremessa a arma em alcance curto, com Pontaria; ela volta voando"
    }];
  }
  if (!maior || !(key === "arremesso" ? arremessavel : aDistancia)) return [];
  return [{
    nome: `Alcance ${NOME_DO_ALCANCE[maior]}`, changes: [ALCANCE(maior)],
    desc: `Alcance ${NOME_DO_ALCANCE[alcance]} passa para ${NOME_DO_ALCANCE[maior]}`
  }];
}

/* ------------------------------------------------------------------ */
/* Mapa e ataque                                                      */
/* ------------------------------------------------------------------ */

/** Quadros entre as bordas de dois tokens ({ x, y, w, h } em quadros). 0: encostados. */
export function quadrosEntre(a, b) {
  const vao = (p, tp, q, tq) => Math.max(q - (p + tp), p - (q + tq), 0);
  return Math.max(vao(a.x, a.w, b.x, b.w), vao(a.y, a.h, b.y, b.h));
}

export const adjacentes = (a, b) => quadrosEntre(a, b) < 0.5;

/** Alcance curto: 9m, seis quadros. */
export const emAlcanceCurto = (a, b) => quadrosEntre(a, b) < 5.5;

/** O ataque é à distância? Arma de disparo ou arremesso, ou alvo longe demais para o corpo a corpo. */
export function ataqueADistancia(proposito, quadros = 0) {
  if (["arremesso", "disparo"].includes(proposito)) return true;
  return quadros >= 2.5;
}

/** Ataque contra Defesa: 20 natural sempre acerta, 1 natural sempre erra. */
export function acerta({ total, natural = null, defesa }) {
  if (natural === 20) return true;
  if (natural === 1) return false;
  return numero(total) >= numero(defesa);
}

/* ------------------------------------------------------------------ */
/* Custos e valores                                                   */
/* ------------------------------------------------------------------ */

/** Veloz: Ataque Extra custa 2 PM; quem já tem o poder paga 1 PM a menos. */
export const custoVeloz = temAtaqueExtra => (temAtaqueExtra ? 1 : 2);

/** PM para devolver ou anular uma magia. */
export function custoContraMagia(key, { custo = 0, circulo = 0 } = {}) {
  if (key === "refletor") return Math.max(0, numero(custo));
  if (key === "reflexiva") return Math.max(1, numero(circulo));
  if (key === "anulador") return 3 * Math.max(1, numero(circulo));
  return 0;
}

/** PV temporários não acumulam: vale o maior. */
export const maiorTemporario = (atual, novo) => Math.max(numero(atual), numero(novo));

/**
 * Compacto: o que gravar em `espacos` e na lembrança do valor original.
 * @returns {{espacos:number, original:number|null}|null} null se nada muda
 */
export function espacosDoCompacto({ ligado, espacos, original }) {
  const guardado = original === undefined ? null : original;
  if (ligado) return numero(espacos) ? { espacos: 0, original: numero(espacos) } : null;
  if (guardado === null) return null;
  // Valor mexido à mão com o encanto ligado já foi guardado; zero é do encanto.
  return { espacos: numero(espacos) || guardado, original: null };
}

/* ------------------------------------------------------------------ */
/* Condições que dão direito a repetir a resistência                  */
/* ------------------------------------------------------------------ */

export const REPETE = {
  resiliente: { custo: 1, condicoes: ["atordoado", "paralisado", "petrificado"] },
  purificador: {
    custo: 2, aliados: true,
    condicoes: ["abalado", "apavorado", "alquebrado", "atordoado", "confuso", "esmorecido", "fascinado", "frustrado", "pasmo"]
  }
};

/** Condição coberta por este encanto entre as do efeito, ou "". */
export function condicaoCoberta(key, statuses) {
  const lista = REPETE[key]?.condicoes ?? [];
  return [...(statuses ?? [])].find(s => lista.includes(s)) ?? "";
}

/* ------------------------------------------------------------------ */
/* Égide: dano que já tinha entrado                                   */
/* ------------------------------------------------------------------ */

/** Soma o dano sofrido depois de um ataque (registros { depoisDe, pv, temp }). */
export function danoDepoisDe(registros, momento) {
  return (registros ?? []).filter(r => r.depoisDe >= momento)
    .reduce((t, r) => ({ pv: t.pv + numero(r.pv), temp: t.temp + numero(r.temp) }), { pv: 0, temp: 0 });
}

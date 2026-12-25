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
 */
export const USOS = {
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
  etereo: {
    nome: "Etéreo", custo: 3, rodadas: 1, umaPorCena: true, acao: "",
    ligar: "ficar incorpóreo", desligar: "voltar ao normal", ativo: "incorpóreo",
    icone: "fa-solid fa-ghost", img: "icons/magic/death/undead-ghost-strike-white.webp",
    changes: [],
    feito: "Incorpóreo por 1 rodada: só é afetado por efeitos mágicos ou por outras criaturas incorpóreas, atravessa objetos sólidos e tem Força nula.",
    aoAcabar: "Voltou ao normal. Se estiver dentro de um objeto sólido, é expelido e perde 1d12 PV a cada 1,5m."
  }
};

/* ------------------------------------------------------------------ */
/* Magias lançadas pelo item                                          */
/* ------------------------------------------------------------------ */

/** `atributo`: atributo da CD que o encanto pede (vazio: o da própria magia). */
export const MAGIAS = {
  fantasmagorico: { magia: "Manto de Sombras", atributo: "" },
  arboreo: { magia: "Controlar Plantas", atributo: "sab" },
  reanimador: { magia: "Curar Ferimentos", atributo: "sab" },
  luminescente: { magia: "Luz", atributo: "car" }
};

/** O que já ter na ficha muda o encanto (tipo do item e nome). */
export const CONHECE = {
  arboreo: { tipo: "magia", nome: "Controlar Plantas" },
  reanimador: { tipo: "magia", nome: "Curar Ferimentos" },
  luminescente: { tipo: "magia", nome: "Luz" },
  embusteiro: { tipo: "poder", nome: "Magia Discreta" },
  inquisidor: { tipo: "poder", nome: "Devoto Fiel" }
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

/** Resumo de uma magia para decidir quais encantos oferecem algo. */
export function resumoDaMagia(sistema = {}) {
  const tipos = (sistema.rolls ?? []).flatMap(r => (r.parts ?? [])
    .map(p => (Array.isArray(p) ? p[1] : "")).filter(Boolean).map(t => [r.type, String(t)]));
  const cura = tipos.some(([, t]) => t.startsWith("cura"));
  const r = sistema.resistencia ?? {};
  return {
    divina: ["div", "uni"].includes(sistema.tipo),
    soDivina: sistema.tipo === "div",
    cura,
    dano: !cura && (sistema.rolls ?? []).some(x => x.type === "dano" && x.parts?.length),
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

/** Qualidade do descanso (multiplicador de PV e PM por nível) uma categoria acima. */
export function melhorarDescanso(modificador) {
  const m = Number(modificador);
  if (m === 0.5) return { valor: 1, nome: "normal" };
  if (m === 1) return { valor: 2, nome: "confortável" };
  if (m === 2) return { valor: 3, nome: "luxuosa" };
  return null;
}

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

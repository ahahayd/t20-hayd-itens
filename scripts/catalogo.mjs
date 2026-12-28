/**
 * t20-hayd-itens | catalogo.mjs
 * Catálogo completo de Melhorias, Encantos e Materiais Especiais do
 * Tormenta20 — Livro Básico (T20), Ameaças de Arton (AA), Heróis de
 * Arton (HA) e Deuses de Arton (DA).
 *
 * Formato dos efeitos (shorthand → ActiveEffect via montarEfeitosAE):
 *   { changes: [{key, value, mode?}] }       → efeito de uso (onuse+self)
 *   { ..., custo: "2" }                      → efeito de uso com custo em PM
 *   { ..., passivo: true }                   → efeito passivo (transfer)
 *   { ..., skill: true }                     → efeito de perícia (padrão "balanced")
 *   { ..., condicao: "enredado" }            → vira change { key: "condicao",
 *     mode: CUSTOM, value: "enredado" } no MESMO efeito de uso (junto de
 *     acerto/dano, se houver) — o sistema anexa a condição oficial ao uso
 *     e oferece a aplicação no alvo pelo cartão do chat. Aceita array.
 *
 * Chaves especiais de change (motor de rolagem do T20):
 *   ataque, dano, criticoM (-1 = +1 margem), criticoX, danoCritico,
 *   danoMultiplicavel, ignoraRD (mode 2) e passos (mode 0 / CUSTOM).
 *   Dano tipado: valor "2d6[frio]" — tipos: acido, corte, eletricidade,
 *   essencia, fogo, frio, impacto, luz, psiquico, perfuracao, trevas.
 */

import { preencherMarcadores, temMarcadores } from "./regras.mjs";
import { ehV14 } from "./versao.mjs";

export const MODULO = "t20-hayd-itens";

/** true quando o módulo de tema t20-hayd-ui está ativo no mundo. */
export function temaHayd() {
  return game.modules?.get("t20-hayd-ui")?.active === true;
}

/* ================================================================== */
/* Categorias de item                                                 */
/* ================================================================== */

export const CATEGORIAS = {
  arma:       "Armas",
  municao:    "Munições",
  armadura:   "Armaduras",
  escudo:     "Escudos",
  esoterico:  "Esotéricos",
  ferramenta: "Ferramentas",
  vestuario:  "Vestuários",
  acessorio:  "Acessórios",
  geral:      "Qualquer item"
};

/**
 * Categorias naturais de um item do sistema (a primeira é a principal).
 * O usuário pode "quebrar o padrão" e escolher entradas de qualquer
 * categoria (ex.: manopla que recebe melhorias de arma).
 */
export function categoriasDoItem(item) {
  if (item.type === "arma") return ["arma", "geral"];
  if (item.type === "consumivel" && item.system?.tipo === "ammo") return ["municao", "arma", "geral"];
  if (item.type === "equipamento") {
    switch (item.system?.tipo) {
      case "leve":
      case "pesada":     return ["armadura", "geral"];
      case "escudo":     return ["escudo", "geral"];
      case "esoterico":  return ["esoterico", "arma", "geral"];
      case "ferramenta": return ["ferramenta", "geral"];
      case "traje":      return ["vestuario", "acessorio", "geral"];
      default:           return ["acessorio", "geral"];
    }
  }
  return [];
}

/** Itens que recebem a nova aba (mesmo critério do sistema, sem restrição de subtipo). */
export function itemElegivel(item) {
  if (item.type === "arma") return true;
  if (item.type === "equipamento") return true;
  if (item.type === "consumivel" && item.system?.tipo === "ammo") return true;
  return false;
}

/** Categoria de preço de material para um item. */
export function categoriaMaterialDoItem(item) {
  if (item.type === "arma") return "arma";
  if (item.type === "consumivel" && item.system?.tipo === "ammo") return "arma";
  if (item.type === "equipamento") {
    switch (item.system?.tipo) {
      case "leve":      return "armaduraLeve";
      case "pesada":    return "armaduraPesada";
      case "escudo":    return "escudo";
      case "esoterico": return "esoterico";
      default:          return "arma";
    }
  }
  return "arma";
}

/* ================================================================== */
/* Tabelas de preço (T20 p.164 e p.334; munições pela metade, T20 p.178)*/
/* ================================================================== */

/**
 * Preço acumulado por quantidade de melhorias. Oficial até 4; acima
 * disso extrapola a progressão triangular da tabela (300×10×T(n−1)):
 * 5 → 30.000, 6 → 45.000, 7 → 63.000…
 */
export function precoMelhorias(n) {
  if (n <= 0) return 0;
  const oficial = { 1: 300, 2: 3000, 3: 9000, 4: 18000 };
  if (oficial[n]) return oficial[n];
  // Extrapolação: multiplicador 10 × triangular(n−1) sobre T$ 300
  // (2→10, 3→30, 4→60, 5→100, 6→150…)
  const t = ((n - 1) * n) / 2;
  return 300 * 10 * t;
}

/**
 * Preço acumulado por quantidade de encantos. Oficial até 3; acima
 * disso segue dobrando (18.000 × 2^(n−1)): 4 → 144.000, 5 → 288.000…
 */
export function precoEncantos(n) {
  if (n <= 0) return 0;
  return 18000 * Math.pow(2, n - 1);
}

/* ================================================================== */
/* Condições (nomes idênticos à lista do livro base)                  */
/* ================================================================== */

export const CONDICOES = {
  abalado: "Abalado", atordoado: "Atordoado", cego: "Cego",
  debilitado: "Debilitado", desprevenido: "Desprevenido",
  "em-chamas": "Em Chamas", enjoado: "Enjoado", enredado: "Enredado",
  envenenado: "Envenenado", fascinado: "Fascinado", fraco: "Fraco",
  lento: "Lento", ofuscado: "Ofuscado", sangrando: "Sangrando",
  vulneravel: "Vulnerável"
};

/** Redução de dano de um tipo (dano = RD geral), como o próprio sistema monta. */
const RD = (tipo, valor) => ({ key: `system.tracos.resistencias.${tipo}.bonus`, value: String(valor) });
/**
 * "RD X/tipo": RD X contra todo dano, EXCETO o tipo — o campo "Exceção" da
 * RD na ficha do ator. (RD X/mágico não tem equivalente no sistema.)
 */
const RDExceto = (tipo, valor) => ({ key: `system.tracos.resistencias.${tipo}.excecao`, value: String(valor) });

/**
 * Chance de ignorar o dano extra do crítico: o campo Fortificação que o T20
 * Hayd GMTools põe nas Resistências da ficha. Fontes não somam, vale a maior:
 * o modo é o personalizado, resolvido em fortificacao.mjs.
 */
const FORTIFICACAO = valor => ({ key: "flags.t20-hayd-gmtools.fortificacao", value: String(valor), mode: 0 });

/** "Resistência a X +N": opção em Fortitude, Reflexos e Vontade, que o jogador marca quando for o caso. */
const resistirA = (nome, contra, valor, extras = {}) => ({
  skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, nome, changes: [{ key: "roll", value: String(valor) }],
  desc: `+${valor} no teste de resistência contra ${contra}`, ...extras
});

/** "A CD dos seus efeitos de X aumenta em N": opção nas magias e nos poderes que pedem resistência. */
const cdContra = (nome, efeitos, valor) => ({
  spell: true, poder: true, suspenso: true, nome, linha: { se: ["resistencia"] }, changes: [{ key: "cd", value: String(valor) }],
  desc: `+${valor} na CD ${efeitos}`
});

/* ================================================================== */
/* MELHORIAS                                                          */
/* ================================================================== */

export const MELHORIAS = {
  /* ---------------- Armas (T20 / AA / HA / DA) ---------------- */
  "certeira": { nome: "Certeira", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.164",
    beneficio: "+1 nos testes de ataque",
    efeitos: [{ changes: [{ key: "ataque", value: "1" }] }] },

  "pungente": { nome: "Pungente", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.165",
    beneficio: "+2 nos testes de ataque (substitui o bônus de Certeira)", prereqs: ["certeira"], substitui: ["certeira"],
    efeitos: [{ changes: [{ key: "ataque", value: "2" }] }] },

  "cruel": { nome: "Cruel", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.164",
    beneficio: "+1 nas rolagens de dano",
    efeitos: [{ changes: [{ key: "dano", value: "1" }] }] },

  "atroz": { nome: "Atroz", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.164",
    beneficio: "+2 nas rolagens de dano (substitui o bônus de Cruel)", prereqs: ["cruel"], substitui: ["cruel"],
    efeitos: [{ changes: [{ key: "dano", value: "2" }] }] },

  "equilibrada": { nome: "Equilibrada", tipo: "melhoria", cats: ["arma"], fonte: "T20 p.165",
    beneficio: "+2 em testes de manobras de combate (desarmar, quebrar…)",
    efeitos: [{ changes: [{ key: "ataque", value: "2" }],
      opcional: true, desc: "Use somente em testes de manobras de combate (desarmar, quebrar, derrubar…)" }] },

  "harmonizada": { nome: "Harmonizada", tipo: "melhoria", cats: ["arma"], fonte: "T20 p.165",
    beneficio: "Uma habilidade de ataque escolhida custa −1 PM com esta arma", prereqs: ["*"],
    efeitos: [{ custo: "-1", desc: "Reduz em −1 PM o custo de uma habilidade ativada junto ao ataque" }] },

  "injecao-alquimica": { nome: "Injeção Alquímica", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.165",
    beneficio: "Ao acertar, libera uma dose de preparado carregada na arma ou munição (2 doses; clique direito no item para carregar)",
    especial: "alquimica", efeitos: [] },

  "macica": { nome: "Maciça", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.165",
    beneficio: "+1 no multiplicador de crítico (não pode ser Precisa)", conflita: ["precisa"],
    efeitos: [{ changes: [{ key: "criticoX", value: "1" }] }] },

  "mira-telescopica": { nome: "Mira Telescópica", tipo: "melhoria", cats: ["arma"], fonte: "T20 p.165",
    beneficio: "Aumenta o alcance da arma em uma categoria (só armas de disparo, exceto fundas)",
    nota: "Ajuste o alcance manualmente na ficha da arma", efeitos: [] },

  "precisa": { nome: "Precisa", tipo: "melhoria", cats: ["arma", "municao"], fonte: "T20 p.165",
    beneficio: "+1 na margem de ameaça (não pode ser Maciça)", conflita: ["macica"],
    efeitos: [{ changes: [{ key: "criticoM", value: "-1" }] }] },

  "penetrante": { nome: "Penetrante", tipo: "melhoria", cats: ["arma", "municao"], fonte: "AA p.399",
    beneficio: "Ignora 5 pontos de redução de dano", prereqs: ["cruel"],
    efeitos: [{ changes: [{ key: "ignoraRD", value: "5" }] }] },

  "farpada": { nome: "Farpada", tipo: "melhoria", cats: ["arma", "municao"], fonte: "HA p.239",
    beneficio: "Acerto crítico deixa o alvo sangrando, com −5 em Constituição para remover (só corte/perfuração)",
    prereqs: ["cruel"],
    efeitos: [{ condicao: "sangrando", desc: "Aplique ao alvo em um acerto crítico (−5 em Con para remover)" }] },

  "fosforo": { nome: "Fósforo", tipo: "melhoria", cats: ["municao"], fonte: "HA p.239",
    beneficio: "Dano −1 passo; ao atingir, ofusca o alvo por 1 rodada (só munições)",
    efeitos: [{ changes: [{ key: "passos", value: "-1", mode: 0 }], condicao: "ofuscado",
      desc: "Dano −1 passo; o alvo atingido fica ofuscado por 1 rodada" }] },

  "guarda": { nome: "Guarda", tipo: "melhoria", cats: ["arma"], fonte: "HA p.239",
    beneficio: "+1 na Defesa e em testes contra manobras (só corpo a corpo)",
    efeitos: [
      { passivo: true, changes: [{ key: "system.attributes.defesa.bonus", value: "1" }] },
      { nome: "Resistir a manobras", changes: [{ key: "ataque", value: "1" }],
        opcional: true, desc: "+1 no teste para resistir a uma manobra de combate" }
    ] },

  "incendiaria": { nome: "Incendiária", tipo: "melhoria", cats: ["municao"], fonte: "HA p.239",
    beneficio: "+1 de dano de fogo; se acertar por 5 ou mais, deixa o alvo em chamas (só munições)",
    efeitos: [{ changes: [{ key: "dano", value: "1[fogo]" }], condicao: "em-chamas",
      desc: "+1 de dano de fogo; aplique Em Chamas se o ataque acertar por 5 ou mais" }] },

  "pressurizada": { nome: "Pressurizada", tipo: "melhoria", cats: ["arma"], fonte: "HA p.240",
    beneficio: "Após pressurizar (ação completa), +2 no ataque e no dano no próximo ataque (impacto corpo a corpo/armas de fogo)",
    efeitos: [{ nome: "Pressurizado (ativo)", nomeExato: true, changes: [{ key: "ataque", value: "2" }, { key: "dano", value: "2" }],
      opcional: true, desc: "Marque somente se a arma foi pressurizada com uma ação completa" }] },

  "conduite": { nome: "Conduíte", tipo: "melhoria", cats: ["arma"], fonte: "DA p.54",
    beneficio: "O custo do poder Abençoar Arma nesta arma é reduzido em −1 PM",
    escolha: { tipos: ["poder"], sugestao: "Abençoar Arma", rotulo: "Poder Abençoar Arma" },
    efeitos: [{ poder: true, custo: "-1", restritoAEscolha: true, suspenso: false,
      desc: "Reduz em −1 PM o custo de Abençoar Arma usada nesta arma" }] },

  /* ---------------- Armaduras e Escudos ---------------- */
  "ajustada": { nome: "Ajustada", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "T20 p.164",
    beneficio: "Penalidade de armadura −1",
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.pda", value: "1" }],
      desc: "Reduz a penalidade de armadura em 1" }] },

  "sob-medida": { nome: "Sob Medida", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "T20 p.165",
    beneficio: "Penalidade de armadura −2, apenas para o usuário específico (substitui o bônus de Ajustada)",
    prereqs: ["ajustada"], substitui: ["ajustada"],
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.pda", value: "2" }],
      desc: "Reduz a penalidade de armadura em 2 (apenas para o dono)" }] },

  "delicada": { nome: "Delicada", tipo: "melhoria", cats: ["armadura"], fonte: "T20 p.164",
    beneficio: "Permite aplicar 1 ponto de Destreza na Defesa (só armadura pesada; não pode ser Reforçada)",
    conflita: ["reforcada"], nota: "Ajuste o limite de Destreza manualmente", efeitos: [] },

  "espinhosa-armadura": { nome: "Espinhosa (Armadura)", tipo: "melhoria", cats: ["armadura"], fonte: "T20 p.164",
    beneficio: "Ao agarrar/ser agarrado, causa dano de perfuração igual à sua Força",
    especial: "espinhosa-armadura", efeitos: [] },

  "espinhoso-escudo": { nome: "Espinhoso (Escudo)", tipo: "melhoria", cats: ["escudo"], fonte: "T20 p.164",
    beneficio: "Aumenta o dano de um ataque com o escudo em um passo",
    efeitos: [{ changes: [{ key: "passos", value: "1", mode: 0 }],
      opcional: true, desc: "Use ao atacar com o escudo" }] },

  "polida": { nome: "Polida", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "T20 p.165",
    beneficio: "+5 na Defesa na primeira rodada de combate (ambientes iluminados)",
    especial: "polida", efeitos: [] },

  "reforcada": { nome: "Reforçada", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "T20 p.165",
    beneficio: "+1 na Defesa e +1 na penalidade de armadura (não pode ser Delicada)", conflita: ["delicada"],
    efeitos: [{ passivo: true, changes: [
      { key: "system.attributes.defesa.bonus", value: "1" },
      { key: "system.attributes.defesa.pda", value: "-1" }
    ] }] },

  "selada": { nome: "Selada", tipo: "melhoria", cats: ["armadura"], fonte: "T20 p.165",
    beneficio: "+1 nos testes de resistência (só armaduras pesadas)",
    efeitos: [{ passivo: true, changes: [{ key: "system.modificadores.pericias.resistencia", value: "+1" }] }] },

  "balistico": { nome: "Balístico", tipo: "melhoria", cats: ["escudo"], fonte: "HA p.239",
    beneficio: "Ao atacar com o escudo, gaste 1 bala para +2d6 de dano (2 balas; recarregar é ação completa)",
    prereqs: ["reforcada"], especial: "balistico",
    efeitos: [{ nome: "Bala", changes: [{ key: "dano", value: "2d6" }],
      desc: "Gasta 1 bala carregada no escudo" }] },

  "injetora": { nome: "Injetora", tipo: "melhoria", cats: ["armadura"], fonte: "HA p.240",
    beneficio: "Ação de movimento para acionar e ingerir 1 dose de preparado ou poção (1 dose; clique direito na armadura para carregar — ação completa)",
    nota: "Com a automação desligada, use a poção/preparado do inventário normalmente",
    especial: "injetora", efeitos: [] },

  "prudente": { nome: "Prudente", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "HA p.240",
    beneficio: "1×/dia, role duas vezes na tabela de falhas críticas e escolha o resultado (regra opcional)",
    efeitos: [] },

  "diligente": { nome: "Diligente", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "DA p.54",
    beneficio: "Reduz o custo do poder Prece de Combate em −1 PM",
    escolha: { tipos: ["poder"], sugestao: "Prece de Combate", rotulo: "Poder Prece de Combate" },
    efeitos: [{ poder: true, custo: "-1", restritoAEscolha: true, suspenso: false,
      desc: "Reduz em −1 PM o custo de Prece de Combate" }] },

  "inscrito": { nome: "Inscrito", tipo: "melhoria", cats: ["armadura", "escudo"], fonte: "DA p.54",
    beneficio: "Conta como símbolo sagrado da divindade (+1 em testes de resistência para devotos)",
    efeitos: [{ passivo: true, changes: [{ key: "system.modificadores.pericias.resistencia", value: "+1" }] }] },

  /* ---------------- Esotéricos ---------------- */
  "canalizador": { nome: "Canalizador", tipo: "melhoria", cats: ["esoterico"], fonte: "T20 p.164",
    beneficio: "+1 no limite de PM que pode gastar por magia",
    nota: "Limite de PM não é automatizável; aplique manualmente", efeitos: [] },

  "energetico": { nome: "Energético", tipo: "melhoria", cats: ["esoterico"], fonte: "T20 p.164",
    beneficio: "Suas magias que causam dano causam +1d6 do mesmo tipo",
    efeitos: [{ spell: true, linha: { se: ["dano"] }, changes: [{ key: "dano", value: "1d6" }] }] },

  "harmonizado-esoterico": { nome: "Harmonizado (Esotérico)", tipo: "melhoria", cats: ["esoterico"], fonte: "T20 p.165",
    beneficio: "Uma magia escolhida custa −1 PM",
    escolha: { tipos: ["magia"], rotulo: "Magia escolhida" },
    efeitos: [{ spell: true, custo: "-1", restritoAEscolha: true, suspenso: false,
      desc: "Reduz em −1 PM o custo da magia escolhida" }] },

  "poderoso": { nome: "Poderoso", tipo: "melhoria", cats: ["esoterico"], fonte: "T20 p.165",
    beneficio: "+1 na CD para resistir às suas magias",
    efeitos: [{ spell: true, linha: { se: ["resistencia"] }, changes: [{ key: "cd", value: "1" }] }] },

  "vigilante": { nome: "Vigilante", tipo: "melhoria", cats: ["esoterico"], fonte: "T20 p.165",
    beneficio: "+2 na Defesa",
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.bonus", value: "2" }] }] },

  "potencializador": { nome: "Potencializador", tipo: "melhoria", cats: ["esoterico"], fonte: "HA p.240",
    beneficio: "+2 no limite de PM que pode gastar por magia (substitui o bônus de Canalizador)",
    prereqs: ["canalizador"], substitui: ["canalizador"],
    nota: "Limite de PM não é automatizável; aplique manualmente", efeitos: [] },

  /* ---------------- Ferramentas e Vestuário ---------------- */
  "aprimorado": { nome: "Aprimorado", tipo: "melhoria", cats: ["ferramenta", "vestuario"], fonte: "T20 p.164",
    beneficio: "+1 em testes da perícia modificada pelo item", escolhePericia: true,
    efeitos: [{ skill: true, changes: [{ key: "roll", value: "1" }],
      desc: "+1 na rolagem da perícia modificada pelo item" }] },

  "multifuncional": { nome: "Multifuncional", tipo: "melhoria", cats: ["ferramenta", "vestuario"], fonte: "AA p.399",
    beneficio: "O item passa a funcionar também para uma segunda perícia do mesmo atributo-chave",
    efeitos: [] },

  "brasonado": { nome: "Brasonado", tipo: "melhoria", cats: ["ferramenta", "vestuario"], fonte: "HA p.240",
    beneficio: "Pode substituir o primeiro teste de Diplomacia (mudar atitude) da cena por outra perícia do item",
    conflita: ["discreto"], efeitos: [] },

  "usado": { nome: "Usado", tipo: "melhoria", cats: ["ferramenta", "vestuario"], fonte: "HA p.240",
    beneficio: "1×/dia, role novamente um 1 natural em teste de perícia com o item",
    efeitos: [] },

  /* ---------------- Qualquer categoria ---------------- */
  "banhado-a-ouro": { nome: "Banhado a Ouro", tipo: "melhoria", cats: ["geral"], fonte: "T20 p.164",
    beneficio: "+2 em Diplomacia",
    efeitos: [{ passivo: true, changes: [{ key: "system.pericias.dipl.bonus", value: "2" }] }] },

  "cravejado-de-gemas": { nome: "Cravejado de Gemas", tipo: "melhoria", cats: ["geral"], fonte: "T20 p.164",
    beneficio: "+2 em Enganação",
    efeitos: [{ passivo: true, changes: [{ key: "system.pericias.enga.bonus", value: "2" }] }] },

  "discreto": { nome: "Discreto", tipo: "melhoria", cats: ["geral"], fonte: "T20 p.164",
    beneficio: "Ocupa −1 espaço (mínimo 1) e +5 em Ladinagem para ser ocultado", conflita: ["brasonado"],
    efeitos: [{ skill: true, periciaFixa: "ladi", suspenso: true,
      nome: "Ocultar {objeto} (Discreto): {arma}", nomeExato: true,
      changes: [{ key: "roll", value: "5" }],
      desc: "+5 em Ladinagem para ocultar {arma}" }] },

  "macabro": { nome: "Macabro", tipo: "melhoria", cats: ["geral"], fonte: "T20 p.165",
    beneficio: "+2 em Intimidação, −2 em Diplomacia",
    efeitos: [{ passivo: true, changes: [
      { key: "system.pericias.inti.bonus", value: "2" },
      { key: "system.pericias.dipl.bonus", value: "-2" }
    ] }] },

  "deslumbrante": { nome: "Deslumbrante", tipo: "melhoria", cats: ["armadura", "vestuario"], fonte: "HA p.240",
    beneficio: "+1 na CD para resistir às suas habilidades baseadas em Carisma",
    prereqs: ["banhado-a-ouro", "cravejado-de-gemas"], prereqAlternativo: true,
    efeitos: [cdContra("Baseada em Carisma", "de uma habilidade baseada em Carisma", 1)] },

  "canonico": { nome: "Canônico", tipo: "melhoria", cats: ["geral"], fonte: "DA p.54",
    beneficio: "Se você for devoto da divindade inscrita, +1 na CD de suas habilidades mágicas",
    efeitos: [{ spell: true, poder: true, suspenso: false, changes: [{ key: "cd", value: "1" }],
      desc: "+1 na CD de magias e poderes (válido apenas se o usuário for devoto da divindade)" }] },

  "devotado": { nome: "Devotado", tipo: "melhoria", cats: ["geral"], fonte: "DA p.54",
    beneficio: "Um poder concedido escolhido custa −1 PM", prereqs: ["inscrito"],
    escolha: { tipos: ["poder"], rotulo: "Poder concedido" },
    efeitos: [{ poder: true, custo: "-1", restritoAEscolha: true, suspenso: false,
      desc: "Reduz em −1 PM o custo do poder concedido escolhido" }] }
};

/* ================================================================== */
/* ENCANTOS                                                           */
/* ================================================================== */

export const ENCANTOS = {
  /* ---------------- Armas — Livro Básico ---------------- */
  "ameacadora": { nome: "Ameaçadora", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Duplica a margem de ameaça da arma (aplicada antes de outros aumentos)",
    especial: "ameacadora", efeitos: [] },

  "anticriatura": { nome: "Anticriatura", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "1×/rodada, 2 PM ao atacar o tipo de criatura escolhido: +4d8 de dano se acertar",
    efeitos: [{ custo: "2", changes: [{ key: "dano", value: "4d8" }],
      desc: "Use somente contra o tipo de criatura da arma" }] },

  "arremesso": { nome: "Arremesso", tipo: "encanto", cats: ["arma"], fonte: "T20 p.335",
    beneficio: "Pode ser arremessada em alcance curto (ou +1 categoria) e volta voando", especial: "arremesso", efeitos: [] },

  "assassina": { nome: "Assassina", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Dados de ataque furtivo viram d8; 2 PM para rolar novamente resultados 1 no furtivo",
    especial: "assassina",
    escolha: { tipos: ["poder"], sugestao: "Ataque Furtivo", rotulo: "Ataque Furtivo" },
    efeitos: [{ nome: "Rolar novamente 1s", custo: "2", gatilho: "assassina",
      desc: "Com o Ataque Furtivo aplicado, todo resultado 1 nos dados do furtivo é rolado novamente (inclusive os novos 1s)" }] },

  "cacadora": { nome: "Caçadora", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Ignora camuflagem leve/total e cobertura leve; +1 categoria de alcance à distância", especial: "cacadora", efeitos: [] },

  "congelante": { nome: "Congelante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+1d6 de frio; 1×/rodada, 2 PM: se acertar, enreda a vítima por 1 rodada",
    efeitos: [
      { changes: [{ key: "dano", value: "1d6[frio]" }] },
      { nome: "Enredar", condicao: "enredado", custo: "2",
        desc: "1×/rodada: se o ataque acertar, a vítima fica enredada por 1 rodada" }
    ] },

  "conjuradora": { nome: "Conjuradora", tipo: "encanto", cats: ["arma"], fonte: "T20 p.335",
    beneficio: "Guarda uma magia; ao acertar, descarrega-a como ação livre sem custo",
    especial: "conjuradora", efeitos: [] },

  "corrosiva": { nome: "Corrosiva", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+1d6 de ácido; 1×/rodada, 2 PM: se acertar, a vítima sofre 4d4 de ácido na próxima rodada",
    efeitos: [
      { changes: [{ key: "dano", value: "1d6[acido]" }] },
      { nome: "Corrosão persistente", custo: "2", aplicaModelo: "corrosiva-acido",
        desc: "1×/rodada: a vítima sofre 4d4 de ácido no início da próxima rodada dela" },
      { modelo: "corrosiva-acido", nome: "Corrosiva: ácido persistente", nomeExato: true,
        changes: [{ key: "dano", mode: 0, value: "4d4[acido]" }], modeloDuracao: { rounds: 1 },
        desc: "Sofre 4d4 de dano de ácido no início do turno" }
    ] },

  "dancarina": { nome: "Dançarina", tipo: "encanto", cats: ["arma"], fonte: "T20 p.335",
    beneficio: "Ação de movimento + 1 PM: a arma flutua e ataca sozinha em alcance curto (sustentada)",
    especial: "dancarina", efeitos: [] },

  "defensora": { nome: "Defensora", tipo: "encanto", cats: ["arma"], fonte: "T20 p.335",
    beneficio: "+2 na Defesa",
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.bonus", value: "2" }] }] },

  "destruidora": { nome: "Destruidora", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+2 no ataque e +2d8 de dano contra construtos e objetos",
    efeitos: [{ changes: [{ key: "ataque", value: "2" }, { key: "dano", value: "2d8" }],
      opcional: true, desc: "Use somente contra construtos e objetos" }] },

  "dilacerante": { nome: "Dilacerante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Acerto crítico causa +10 pontos de dano",
    efeitos: [{ changes: [{ key: "danoCritico", value: "10" }] }] },

  "drenante": { nome: "Drenante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Crítico em criatura viva: ela fica fraca e você ganha 2d10 PV temporários",
    efeitos: [{ condicao: "fraco",
      rolagemExtra: { titulo: "PV temporários (Drenante)", formula: "2d10[curatpv]", soCritico: true, receber: true },
      desc: "Aplique em um acerto crítico; no crítico, os 2d10 PV temporários já saem rolados no chat" }] },

  "eletrica": { nome: "Elétrica", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+1d6 de eletricidade; 1×/rodada, 2 PM: raio de 3d8 em outra criatura em alcance curto",
    efeitos: [
      { changes: [{ key: "dano", value: "1d6[eletricidade]" }] },
      { nome: "Raio secundário", custo: "2",
        rolagemExtra: { titulo: "Raio secundário (Elétrica)", formula: "3d8[eletricidade]" },
        desc: "1×/rodada: um raio causa 3d8 de eletricidade em outra criatura em alcance curto" }
    ] },

  "energetica": { nome: "Energética", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+4 no ataque, ignora 20 de RD e converte o dano em essência; emana luz",
    prereqs: ["formidavel"],
    efeitos: [{ changes: [
      { key: "ataque", value: "4" },
      { key: "ignoraRD", value: "20" },
      { key: "tipoDano", value: "essencia", mode: 5 }
    ] }] },

  "excruciante": { nome: "Excruciante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "Criatura viva atingida fica fraca (se já fraca, debilitada)",
    efeitos: [{ condicao: ["fraco", "debilitado"], desc: "Aplique Fraco à criatura viva atingida (se já fraca, aplique Debilitado)" }] },

  "flamejante": { nome: "Flamejante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.335",
    beneficio: "+1d6 de fogo; 1×/rodada, 2 PM: em vez do ataque, bola de fogo 6d6 em alcance médio", especial: "flamejante",
    efeitos: [
      { changes: [{ key: "dano", value: "1d6[fogo]" }] },
      // Na arma, é pelo botão direito; a munição não se equipa, então sai pelo ataque.
      { soCats: ["municao"], nome: "Bola de fogo", custo: "2",
        rolagemExtra: { titulo: "Bola de fogo (Flamejante)", formula: "6d6[fogo]" },
        desc: "Em vez de atacar: 6d6 de fogo em alcance médio (Reflexos CD For/Des reduz à metade)" }
    ] },

  "formidavel": { nome: "Formidável", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+2 em testes de ataque e rolagens de dano",
    efeitos: [{ changes: [{ key: "ataque", value: "2" }, { key: "dano", value: "2" }] }] },

  "lancinante": { nome: "Lancinante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "No acerto crítico, o +10 do Dilacerante também é multiplicado pelo multiplicador de crítico (regra revisada), ou multiplica todos os bônus numéricos (regra original) — conforme a configuração do sistema. Requer Dilacerante ativo na arma",
    prereqs: ["dilacerante"], especial: "lancinante", efeitos: [] },

  "magnifica": { nome: "Magnífica", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+4 em testes de ataque e rolagens de dano (substitui Formidável — bônus não acumulam)",
    prereqs: ["formidavel"], substitui: ["formidavel"],
    efeitos: [{ changes: [{ key: "ataque", value: "4" }, { key: "dano", value: "4" }] }] },

  "piedosa": { nome: "Piedosa", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+1d8 de dano e todo o dano se torna não letal (1 PM para ativar/desativar)",
    especial: "piedosa",
    efeitos: [{ changes: [{ key: "dano", value: "1d8" }], suspenso: false,
      desc: "+1d8 de dano e todo o dano é não letal enquanto a Piedosa estiver ativa" }] },

  "profana": { nome: "Profana", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+2d8 contra devotos do Bem e criaturas bondosas",
    efeitos: [{ changes: [{ key: "dano", value: "2d8" }],
      opcional: true, desc: "Use somente contra devotos do Bem/criaturas bondosas" }] },

  "sagrada": { nome: "Sagrada", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+2d8 contra devotos do Mal e criaturas malignas",
    efeitos: [{ changes: [{ key: "dano", value: "2d8" }],
      opcional: true, desc: "Use somente contra devotos do Mal/criaturas malignas" }] },

  "sanguinaria": { nome: "Sanguinária", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "Criatura viva atingida fica sangrando (cumulativo)",
    especial: "sanguinaria", efeitos: [] },

  "trovejante": { nome: "Trovejante", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "Acerto crítico atordoa a vítima por 1 rodada (1×/cena; Fortitude evita)",
    efeitos: [{ condicao: "atordoado", desc: "Aplique em acerto crítico, 1×/cena (Fortitude CD For/Des evita)" }] },

  "tumular": { nome: "Tumular", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "+1d8 de trevas; 1×/rodada, 2 PM: o bônus vira +2d8, mas você perde 1d8 PV",
    efeitos: [
      { changes: [{ key: "dano", value: "1d8[trevas]" }] },
      { nome: "Trevas maiores", custo: "2", changes: [{ key: "dano", value: "1d8[trevas]" }],
        desc: "1×/rodada: soma +1d8 de trevas extra (total 2d8), mas você perde 1d8 PV" }
    ] },

  "veloz": { nome: "Veloz", tipo: "encanto", cats: ["arma"], fonte: "T20 p.336",
    beneficio: "Concede Ataque Extra do guerreiro, só com esta arma (se já possui, custo −1 PM)", especial: "veloz", efeitos: [] },

  "venenosa": { nome: "Venenosa", tipo: "encanto", cats: ["arma", "municao"], fonte: "T20 p.336",
    beneficio: "1×/rodada, 2 PM: se acertar, a vítima fica envenenada (1d12 PV/rodada por 3 rodadas)",
    // A condição e o 1d12 por rodada vêm do botão "Envenenar" que o gmtools
    // põe no cartão do ataque (conta as rodadas e rola no início do turno).
    efeitos: [{ custo: "2",
      desc: "Se o ataque acertar, use o botão Envenenar do cartão (perde 1d12 PV por rodada, 3 rodadas)" }] },

  /* ---------------- Armas — Heróis de Arton ---------------- */
  "alvorada": { nome: "Alvorada", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "+1d8 de luz contra mortos-vivos/sensíveis à luz; 1×/rodada, 2 PM cega por 1 rodada",
    efeitos: [
      { changes: [{ key: "dano", value: "1d8[luz]" }], opcional: true, desc: "Use contra mortos-vivos e criaturas com sensibilidade à luz" },
      { nome: "Cegar", condicao: "cego", custo: "2",
        desc: "1×/rodada: cega uma criatura em alcance curto por 1 rodada (1×/cena por criatura; Fortitude evita)" }
    ] },

  "anatema": { nome: "Anátema", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "Criatura atingida: a CD das habilidades mágicas dela sofre −2 por 1 rodada",
    efeitos: [
      { aplicaModelo: "anatema-cd", suspenso: false,
        desc: "Oferece no chat o efeito que reduz em −2 a CD das habilidades mágicas da criatura atingida" },
      { modelo: "anatema-cd", modeloUso: true, modeloFlags: { spell: true, power: true },
        nome: "Anátema: −2 na CD", nomeExato: true, changes: [{ key: "cd", value: "-2" }],
        modeloDuracao: { rounds: 1 }, suspensoNoAlvo: true,
        desc: "−2 na CD de magias e poderes por 1 rodada" }
    ] },

  "brumosa": { nome: "Brumosa", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "A cada acerto, você recebe camuflagem leve por 1 rodada", especial: "brumosa", efeitos: [] },

  "cantante": { nome: "Cantante", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "+2 em Atuação; 1 PM: você e aliados em alcance curto recebem +1 no ataque por 1 rodada", especial: "cantante",
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.atua.bonus", value: "2" }] },
      { acao: true, nome: "Inspirar", custo: "1", aplicaModelo: "cantante-ataque",
        desc: "Você e aliados em alcance curto recebem +1 no ataque por 1 rodada (aplique pelo chat)" },
      { modelo: "cantante-ataque", modeloUso: true, modeloFlags: { attack: true },
        nome: "Cantante: {arma} de {ator}", nomeExato: true, changes: [{ key: "ataque", value: "1" }],
        modeloDuracao: { rounds: 1 }, desc: "+1 nos testes de ataque por 1 rodada" }
    ] },

  "ciclonica": { nome: "Ciclônica", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "+2 contra manobras; 1×/rodada, 1 PM: rajada de vento em cone de 9m que empurra 3m", especial: "ciclonica",
    efeitos: [
      { acao: true, nome: "Rajada", custo: "1",
        desc: "Cone de 9m: criaturas são empurradas 3m (Fortitude CD For/Des evita)" },
      { nome: "Resistir a manobras", changes: [{ key: "ataque", value: "2" }],
        opcional: true, desc: "+2 no teste para resistir a uma manobra de combate" }
    ] },

  "crescente": { nome: "Crescente", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "2 PM: a arma cresce até o fim do turno — dano +1 passo e alcance +1,5m (só corpo a corpo)",
    efeitos: [{ custo: "2", changes: [{ key: "passos", value: "1", mode: 0 }],
      desc: "Dano +1 passo e alcance +1,5m até o fim do turno" }] },

  "cristalina": { nome: "Cristalina", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "+1d6 de luz; 1×/rodada, 1 PM: se acertar, ofusca por 1 rodada",
    efeitos: [
      { changes: [{ key: "dano", value: "1d6[luz]" }] },
      { nome: "Ofuscar", condicao: "ofuscado", custo: "1",
        desc: "1×/rodada: se o ataque acertar, o alvo fica ofuscado por 1 rodada" }
    ] },

  "cronal": { nome: "Cronal", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "3 PM ao atacar: rola dois dados e usa o melhor; o próximo ataque contra você usa o pior de dois",
    prereqs: ["formidavel"],
    efeitos: [{ custo: "3", changes: [{ key: "ataque", value: "kh", mode: 0 }],
      desc: "Rola 2d20 e usa o melhor; o próximo ataque contra você usa o pior de 2d20" }] },

  "cuidadora": { nome: "Cuidadora", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "Errou o ataque: +2 na Defesa por 1 rodada; 1×/rodada, 2 PM: RD 10 contra um dano sofrido", especial: "cuidadora",
    efeitos: [
      { modelo: "cuidadora-rd", nome: "Cuidadora: RD 10", nomeExato: true,
        changes: [{ key: "system.tracos.resistencias.dano.bonus", value: "10" }],
        modeloDuracao: { rounds: 1 }, expiraAoSofrerDano: true,
        desc: "RD 10 contra o próximo dano sofrido" },
      { nome: "Errou o ataque (+2 Defesa)", aplicaModelo: "cuidadora-defesa", suspenso: false,
        desc: "Se o ataque errar, aplique em você pelo chat: +2 na Defesa por 1 rodada" },
      { modelo: "cuidadora-defesa", nome: "Cuidadora: +2 na Defesa", nomeExato: true, naoSuspenso: true,
        changes: [{ key: "system.attributes.defesa.bonus", value: "2" }],
        modeloDuracao: { rounds: 1 }, desc: "+2 na Defesa por 1 rodada" }
    ] },

  "espreitadora": { nome: "Espreitadora", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "2 PM ao atacar: deixa o oponente desprevenido (1×/cena por criatura; Vontade evita)",
    efeitos: [{ condicao: "desprevenido", custo: "2",
      desc: "Aplique ao alvo do ataque (1×/cena por criatura; Vontade CD For/Des evita)" }] },

  "frenetica": { nome: "Frenética", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "A cada acerto, 1 PM: +1 no ataque e dano com ela até o fim da cena (acumulável até +5)",
    especial: "frenetica", efeitos: [] },

  "gargula": { nome: "Gárgula", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "2 PM: convoca uma pequena gárgula parceira (combatente iniciante) até o fim da cena", especial: "gargula",
    efeitos: [
      { modelo: "gargula-combatente", modeloUso: true, modeloFlags: { attack: true },
        nome: "Combatente Iniciante", nomeExato: true, changes: [{ key: "ataque", value: "2" }],
        modeloDuracao: "cena", desc: "Parceiro combatente iniciante (gárgula): +2 nos testes de ataque até o fim da cena" }
    ] },

  "horrenda": { nome: "Horrenda", tipo: "encanto", cats: ["arma"], fonte: "HA p.256",
    beneficio: "+2 em Intimidação; custo de habilidades de medo −1 PM",
    escolha: { tipos: ["poder", "magia"], multipla: true, rotulo: "Habilidades de medo" },
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.inti.bonus", value: "2" }] },
      { poder: true, spell: true, custo: "-1", nome: "Medo", restritoAEscolha: true, suspenso: false,
        desc: "Reduz em −1 PM o custo das habilidades de medo escolhidas" }
    ] },

  "infestada": { nome: "Infestada", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "A cada acerto, 2 PM: enxame causa 2d6 de veneno e deixa enjoado por 1d4 rodadas",
    efeitos: [{ condicao: "enjoado", custo: "2",
      rolagemExtra: { titulo: "Enxame (Infestada)", formula: "2d6[perda]" },
      desc: "O alvo perde 2d6 PV por veneno e fica enjoado por 1d4 rodadas (Fortitude evita a condição)" }] },

  "manafaga": { nome: "Manáfaga", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "Ao acertar: Vontade (CD For/Des) ou o alvo perde 1d4 PM e você ganha 1 PM temporário",
    prereqs: ["formidavel"], efeitos: [] },

  "indignada": { nome: "Indignada", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "Errou o ataque: +2 no próximo teste de ataque até o fim da cena (acumulável)",
    efeitos: [{ nome: "Indignação", changes: [{ key: "ataque", value: "2" }],
      opcional: true, desc: "Marque no próximo ataque após ter errado (acumulável)" }] },

  "rebote": { nome: "Rebote", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.256",
    beneficio: "Erro acumula carga (máx. 3); acerto gasta todas: +1d6 por carga",
    efeitos: [{ nome: "Cargas", changes: [{ key: "dano", value: "1d6" }], aumenta: true,
      opcional: true, desc: "Aplique uma vez por carga acumulada (máx. 3); as cargas são gastas no acerto" }] },

  "reflexiva": { nome: "Reflexiva", tipo: "encanto", cats: ["arma"], fonte: "HA p.257",
    beneficio: "1×/rodada, ao ser alvo de magia, gaste PM igual ao círculo para refleti-la",
    prereqs: ["cristalina"], especial: "reflexiva", efeitos: [] },

  "ressonante": { nome: "Ressonante", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.257",
    beneficio: "Ao acertar, 2 PM: onda de choque psíquica em outra criatura em alcance curto (metade do dano)",
    especial: "ressonante", efeitos: [] },

  "sepulcral": { nome: "Sepulcral", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.257",
    beneficio: "Junto do efeito de Tumular: a criatura atingida não recupera PV por 1d4 rodadas",
    prereqs: ["tumular"], efeitos: [] },

  "sombria": { nome: "Sombria", tipo: "encanto", cats: ["arma"], fonte: "HA p.257",
    beneficio: "+2 em Furtividade; lança Escuridão (se já pode, custo −1 PM)",
    escolha: { tipos: ["magia"], sugestao: "Escuridão", rotulo: "Magia Escuridão" },
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.furt.bonus", value: "2" }] },
      { spell: true, custo: "-1", nome: "Escuridão", restritoAEscolha: true, suspenso: false,
        desc: "Reduz em −1 PM o custo da magia escolhida" }
    ] },

  "vampirica": { nome: "Vampírica", tipo: "encanto", cats: ["arma", "municao"], fonte: "HA p.257",
    beneficio: "1 PM ao atacar: +2d6 de trevas e você recupera PV igual ao dano de trevas causado",
    efeitos: [{ custo: "1", changes: [{ key: "dano", value: "2d6[trevas]" }],
      desc: "Recupere PV igual ao dano de trevas causado" }] },

  /* ---------------- Armaduras e Escudos — T20 ---------------- */
  "abascanto": { nome: "Abascanto", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.337",
    beneficio: "Resistência a magia +5",
    efeitos: [resistirA("Magia", "magia", 5)] },

  "abencoado": { nome: "Abençoado", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.337",
    beneficio: "Redução de trevas 10 e +5 em resistências contra necromancia",
    efeitos: [
      { passivo: true, changes: [RD("trevas", 10)], desc: "Redução de trevas 10" },
      resistirA("Necromancia", "necromancia", 5)
    ] },

  "acrobatico": { nome: "Acrobático", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.337",
    beneficio: "+5 em Acrobacia e ignora a penalidade de armadura nesses testes", especial: "acrobatico",
    efeitos: [{ passivo: true, changes: [{ key: "system.pericias.acro.bonus", value: "5" }] }] },

  "alado": { nome: "Alado", tipo: "encanto", cats: ["armadura"], fonte: "T20 p.337",
    beneficio: "2 PM: asas emergem — deslocamento de voo 12m (sustentado)", especial: "alado", efeitos: [] },

  "animado": { nome: "Animado", tipo: "encanto", cats: ["escudo"], fonte: "T20 p.337",
    beneficio: "Ação de movimento + 1 PM: o escudo flutua e defende sozinho até o fim da cena", especial: "animado", efeitos: [] },

  "assustador": { nome: "Assustador", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.337",
    beneficio: "Ação de movimento + 2 PM: inimigos em alcance curto ficam abalados (Vontade CD Car evita)", especial: "assustador",
    efeitos: [{ acao: true, condicao: "abalado", custo: "2",
      desc: "Aplique aos inimigos em alcance curto que falharem na Vontade (até o fim da cena)" }] },

  "caustica": { nome: "Cáustica", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.337",
    beneficio: "Redução de ácido 10; ação de movimento + 2 PM: seus ataques causam +1d4 de ácido até o fim da cena",
    especial: "caustica",
    efeitos: [
      { passivo: true, changes: [{ key: "system.tracos.resistencias.acido.bonus", value: "10" }],
        desc: "Redução de ácido 10 (sempre ativa)" }
    ] },

  "defensor": { nome: "Defensor", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "+2 na Defesa",
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.bonus", value: "2" }] }] },

  "escorregadio": { nome: "Escorregadio", tipo: "encanto", cats: ["armadura"], fonte: "T20 p.337",
    beneficio: "+10 em Acrobacia para escapar e em manobras contra agarrar", efeitos: [
      { skill: true, periciaFixa: "acro", suspenso: true, linha: {}, nome: "Escapar", changes: [{ key: "roll", value: "10" }],
        desc: "+10 em Acrobacia para escapar" },
      { skill: true, periciaFixa: "luta", suspenso: true, linha: {}, nome: "Contra agarrar", changes: [{ key: "roll", value: "10" }],
        desc: "+10 no teste de manobra para não ser agarrado" },
      { ataque: true, suspenso: true, linha: { se: ["corpoACorpo"] }, nome: "Contra agarrar", changes: [{ key: "ataque", value: "10" }],
        desc: "+10 no teste de manobra para não ser agarrado" }
    ] },

  "esmagador": { nome: "Esmagador", tipo: "encanto", cats: ["escudo"], fonte: "T20 p.338",
    beneficio: "+2 em ataques e dano com o escudo e o dano dele aumenta um passo",
    efeitos: [{ changes: [
      { key: "ataque", value: "2" }, { key: "dano", value: "2" },
      { key: "passos", value: "1", mode: 0 }
    ], opcional: true, desc: "Use ao atacar com o escudo" }] },

  "fantasmagorico": { nome: "Fantasmagórico", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Lança Manto de Sombras", especial: "fantasmagorico", efeitos: [] },

  "fortificado": { nome: "Fortificado", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Chance de ignorar dano extra de crítico/furtivo: 25% (escudos), 50% (armaduras)", nota: "Preenche a Fortificação (%) das Resistências da ficha, campo do T20 Hayd GMTools.",
    efeitos: [
      { soCats: ["escudo"], passivo: true, changes: [FORTIFICACAO(25)], desc: "Fortificação 25%" },
      { soCats: ["armadura"], passivo: true, changes: [FORTIFICACAO(50)], desc: "Fortificação 50%" }
    ] },

  "gelido": { nome: "Gélido", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Redução de frio 10; ação de movimento + 2 PM: 10 PV temporários até o fim da cena", especial: "gelido",
    efeitos: [{ passivo: true, changes: [RD("frio", 10)], desc: "Redução de frio 10" }] },

  "guardiao": { nome: "Guardião", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "+4 na Defesa (substitui Defensor — bônus não acumulam)",
    prereqs: ["defensor"], substitui: ["defensor"],
    efeitos: [{ passivo: true, changes: [{ key: "system.attributes.defesa.bonus", value: "4" }] }] },

  "hipnotico": { nome: "Hipnótico", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Ação padrão + 3 PM: inimigos em alcance curto ficam fascinados por 1d6 rodadas (Vontade CD Car evita)", especial: "hipnotico",
    efeitos: [{ acao: true, condicao: "fascinado", custo: "3",
      desc: "Aplique aos inimigos em alcance curto que falharem na Vontade (1d6 rodadas)" }] },

  "ilusorio": { nome: "Ilusório", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Ação de movimento + 1 PM: o item parece roupa comum, mantendo as propriedades", especial: "ilusorio", efeitos: [] },

  "incandescente": { nome: "Incandescente", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Redução de fogo 10; ação de movimento + 2 PM: 1d6 de fogo em adjacentes no início dos seus turnos",
    especial: "incandescente",
    efeitos: [{ passivo: true, changes: [RD("fogo", 10)], desc: "Redução de fogo 10 (sempre ativa)" }] },

  "invulneravel": { nome: "Invulnerável", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "RD 2 (escudos) ou RD 5 (armaduras)",
    efeitos: [
      { soCats: ["escudo"], passivo: true, changes: [RD("dano", 2)], desc: "RD 2" },
      { soCats: ["armadura"], passivo: true, changes: [RD("dano", 5)], desc: "RD 5" }
    ] },

  "opaco": { nome: "Opaco", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Redução de ácido, eletricidade, fogo e frio 10",
    efeitos: [{ passivo: true, changes: [RD("acido", 10), RD("eletricidade", 10), RD("fogo", 10), RD("frio", 10)],
      desc: "Redução de ácido, eletricidade, fogo e frio 10" }] },

  "protetor": { nome: "Protetor", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "+2 em testes de resistência",
    efeitos: [{ passivo: true, changes: [{ key: "system.modificadores.pericias.resistencia", value: "+2" }] }] },

  "refletor": { nome: "Refletor", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "1×/rodada, ao ser alvo de magia, gaste PM igual ao custo dela para refleti-la", especial: "refletor", efeitos: [] },

  "relampejante": { nome: "Relampejante", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Redução de eletricidade 10; ação de movimento + 2 PM: quem o atacar corpo a corpo sofre 2d6 de eletricidade",
    especial: "relampejante",
    efeitos: [{ passivo: true, changes: [RD("eletricidade", 10)], desc: "Redução de eletricidade 10 (sempre ativa)" }] },

  "reluzente": { nome: "Reluzente", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "Ação de movimento + 2 PM: clarão cega inimigos em alcance curto por 1 rodada (Reflexos CD Car evita)", especial: "reluzente",
    efeitos: [{ acao: true, condicao: "cego", custo: "2",
      desc: "Aplique aos inimigos em alcance curto que falharem em Reflexos (1 rodada)" }] },

  "sombrio": { nome: "Sombrio", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "+5 em Furtividade e ignora a penalidade de armadura nesses testes", especial: "sombrio",
    efeitos: [{ passivo: true, changes: [{ key: "system.pericias.furt.bonus", value: "5" }] }] },

  "zeloso": { nome: "Zeloso", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "T20 p.338",
    beneficio: "1×/rodada, quando aliado adjacente é alvo de ataque, 1 PM para se tornar o alvo", especial: "zeloso", efeitos: [] },

  /* ---------------- Armaduras e Escudos — HA ---------------- */
  "abissal": { nome: "Abissal", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "Redução de ácido e fogo 10; 1×/rodada, 1 PM: 2d6 de ácido ou fogo em criatura adjacente", especial: "abissal",
    efeitos: [{ passivo: true, changes: [RD("acido", 10), RD("fogo", 10)], desc: "Redução de ácido e fogo 10" }] },

  "ancorada": { nome: "Ancorada", tipo: "encanto", cats: ["armadura"], fonte: "HA p.259",
    beneficio: "+5 em Atletismo para escalar; 1 PM: deslocamento de escalada 12m (sustentado)", especial: "ancorada",
    efeitos: [
      { skill: true, periciaFixa: "atle", suspenso: true, linha: {}, nome: "Escalar", changes: [{ key: "roll", value: "5" }],
        desc: "+5 em Atletismo para escalar" }
    ] },

  "anulador": { nome: "Anulador", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "1×/rodada, ao ser alvo de magia, 3 PM por círculo para anulá-la", prereqs: ["abascanto"], especial: "anulador", efeitos: [] },

  "arboreo": { nome: "Arbóreo", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "Resistência a magia divina +5; lança Controlar Plantas", especial: "arboreo",
    efeitos: [
      { skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, nome: "Magia divina", changes: [{ key: "roll", value: "5" }],
        desc: "+5 no teste de resistência contra magia divina" },
      { spell: true, itensFixos: ["Controlar Plantas"], seConhece: true, suspenso: false, custo: "-1",
        desc: "Reduz em −1 PM o custo de Controlar Plantas, que você já conhece" }
    ] },

  "astuto": { nome: "Astuto", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "+5 em Intuição e Percepção; 1×/rodada, 3 PM: detecta escondidos/invisíveis em alcance curto", especial: "astuto",
    efeitos: [{ passivo: true, changes: [
      { key: "system.pericias.intu.bonus", value: "5" },
      { key: "system.pericias.perc.bonus", value: "5" }
    ] }] },

  "densa": { nome: "Densa", tipo: "encanto", cats: ["armadura"], fonte: "HA p.259",
    beneficio: "Deslocamento de inimigos em alcance curto −3m; 2 PM: abalados e lentos por 1d4 rodadas (CD For ou Des evita)", especial: "densa",
    efeitos: [{ acao: true, condicao: ["abalado", "lento"], custo: "2",
      desc: "Inimigos em alcance curto ficam abalados e lentos por 1d4 rodadas (CD For/Des evita)" }] },

  "egide": { nome: "Égide", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "+5 na Defesa contra ataques à distância; 1×/cena, 3 PM: ignora um dano à distância", especial: "egide", efeitos: [] },

  "enraizada": { nome: "Enraizada", tipo: "encanto", cats: ["armadura"], fonte: "HA p.259",
    beneficio: "+5 contra derrubar e empurrar; 2 PM: +5 contra outro efeito de movimento", efeitos: [
      { skill: true, periciaFixa: "luta", suspenso: true, linha: {}, nome: "Contra derrubar e empurrar", changes: [{ key: "roll", value: "5" }],
        desc: "+5 para resistir às manobras derrubar e empurrar" },
      // Quem resiste a uma manobra costuma rolar o ataque da arma, não a perícia.
      { ataque: true, suspenso: true, linha: { se: ["corpoACorpo"] }, nome: "Contra derrubar e empurrar", changes: [{ key: "ataque", value: "5" }],
        desc: "+5 para resistir às manobras derrubar e empurrar" },
      { skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, custo: "2", nome: "Efeito de movimento", changes: [{ key: "roll", value: "5" }],
        desc: "+5 no teste de resistência contra outro efeito de movimento" }
    ] },

  "esmerico": { nome: "Esmérico", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "Redução de ácido 10, resistência a veneno +5; 1 PM: estende a proteção a aliados em alcance curto (sustentado)", especial: "esmerico",
    efeitos: [
      { passivo: true, changes: [RD("acido", 10)], desc: "Redução de ácido 10" },
      resistirA("Veneno", "veneno", 5)
    ] },

  "estigio": { nome: "Estígio", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.259",
    beneficio: "1×/cena, se reduzido a 0 PV, 5 PM para ficar com 1 PV", prereqs: ["abencoado"], especial: "estigio", efeitos: [] },

  "etereo": { nome: "Etéreo", tipo: "encanto", cats: ["armadura"], fonte: "HA p.260",
    beneficio: "1×/cena, 3 PM: incorpóreo por 1 rodada", especial: "etereo", efeitos: [] },

  "geomantico": { nome: "Geomântico", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "RD 10/impacto e fortificação 25%; lança Controlar Terra (CD Car; se já conhece, −1 PM)", especial: "geomantico",
    efeitos: [
      { passivo: true, changes: [RDExceto("impacto", 10), FORTIFICACAO(25)], desc: "RD 10 contra todo dano, exceto impacto, e fortificação 25%" },
      { spell: true, itensFixos: ["Controlar Terra"], seConhece: true, suspenso: false, custo: "-1",
        desc: "Reduz em −1 PM o custo de Controlar Terra, que você já conhece" }
    ] },

  "ligeira": { nome: "Ligeira", tipo: "encanto", cats: ["armadura"], fonte: "HA p.260",
    beneficio: "Pode ser vestida/removida como ação livre", nota: "Lembrete: vista ou remova a armadura como ação livre.", efeitos: [] },

  "luminescente": { nome: "Luminescente", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "Lança Luz como clérigo; sensíveis à luz podem ficar cegos", especial: "luminescente",
    efeitos: [
      { spell: true, itensFixos: ["Luz"], seConhece: true, suspenso: false, custo: "-1",
        desc: "Reduz em −1 PM o custo de Luz, que você já conhece" },
      { spell: true, itensFixos: ["Luz"], suspenso: true, nome: "Cegar sensíveis à luz", condicao: "cego",
        linha: { umaPorCena: true }, gatilho: "encanto-cena",
        desc: "1×/cena: criaturas sensíveis à luz na área ficam cegas por 1 rodada (Vontade evita)" }
    ] },

  "pristino": { nome: "Prístino", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "Resistência a necromancia e veneno +5; 2 PM: remove doente/enjoado/envenenado de adjacente", especial: "pristino",
    efeitos: [resistirA("Necromancia ou veneno", "necromancia e veneno", 5)] },

  "purificador": { nome: "Purificador", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "Resistência a medo e mental +5; 2 PM: aliado repete resistência contra esses efeitos", especial: "purificador",
    efeitos: [
      { skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, nome: "Medo ou mental", changes: [{ key: "roll", value: "5" }],
        desc: "+5 no teste de resistência contra medo e efeitos mentais" }
    ] },

  "reanimador": { nome: "Reanimador", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "Lança Curar Ferimentos (CD Sab; se já conhece, −1 PM)", especial: "reanimador",
    efeitos: [
      { spell: true, itensFixos: ["Curar Ferimentos"], seConhece: true, suspenso: false, custo: "-1",
        desc: "Reduz em −1 PM o custo de Curar Ferimentos, que você já conhece" }
    ] },

  "replicante": { nome: "Replicante", tipo: "encanto", cats: ["armadura"], fonte: "HA p.260",
    beneficio: "Ao ser atingido corpo a corpo, 1 PM: causa 2d6 do mesmo tipo ao atacante e reduz o dano sofrido",
    especial: "replicante", efeitos: [] },

  "resiliente": { nome: "Resiliente", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "Resistência a atordoamento/paralisia/petrificação +5; 1 PM: repete resistência contra essas condições",
    especial: "resiliente",
    efeitos: [
      { skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, nome: "Atordoamento, paralisia ou petrificação", changes: [{ key: "roll", value: "5" }],
        desc: "+5 no teste de resistência contra atordoamento, paralisia e petrificação" }
    ] },

  "vortice": { nome: "Vórtice", tipo: "encanto", cats: ["armadura", "escudo"], fonte: "HA p.260",
    beneficio: "1 PM: puxa criatura em alcance curto para adjacente (Fortitude CD For evita)", especial: "vortice",
    efeitos: [{ acao: true, nome: "Puxar", custo: "1", desc: "Puxa uma criatura em alcance curto para adjacente a você" }] },

  /* ---------------- Esotéricos — HA ---------------- */
  "abafador": { nome: "Abafador", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Criatura que falha na resistência contra sua magia: CD das habilidades dela −2 por 1 rodada", especial: "abafador", efeitos: [] },

  "belico": { nome: "Bélico", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Magias de dano causam +1d10 de essência",
    efeitos: [{ spell: true, linha: { se: ["dano"] }, changes: [{ key: "dano", value: "1d10[essencia]" }] }] },

  "caridoso": { nome: "Caridoso", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Magia benéfica em aliado (≥1 PM) gera 1 PM temporário para a próxima magia", especial: "caridoso", efeitos: [] },

  "chocante": { nome: "Chocante", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Magias de eletricidade: +1 dado do mesmo tipo e ofuscam por 1 rodada",
    efeitos: [{ spell: true, linha: { se: ["dano"], marcar: ["eletricidade"], exata: true }, changes: [{ key: "dano", value: "1d" }], condicao: "ofuscado",
      desc: "Use em magias de eletricidade: +1 dado e os alvos ficam ofuscados por 1 rodada" }] },

  "clemente": { nome: "Clemente", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Magias de cura curam +1 dado do mesmo tipo",
    efeitos: [{ spell: true, linha: { se: ["cura"] }, changes: [{ key: "dano", value: "1d" }], desc: "Use em magias de cura" }] },

  "contido": { nome: "Contido", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.260",
    beneficio: "Magia de dano: +1 PM para causar dano não letal",
    efeitos: [{ spell: true, custo: "1", linha: { se: ["dano"] }, desc: "O dano da magia se torna não letal" }] },

  "embusteiro": { nome: "Embusteiro", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Usa Magia Discreta (se já possui, −1 PM e soma Carisma na CD para perceber)", especial: "embusteiro",
    efeitos: [
      { spell: true, seConhece: false, suspenso: true, custo: "2", nome: "Magia Discreta", linha: {},
        desc: "Lança sem gesticular nem falar; perceber exige Misticismo CD 20" },
      { spell: true, seConhece: true, suspenso: true, custo: "-1", nome: "Magia Discreta mais barata", linha: {},
        desc: "Com Magia Discreta: −1 PM, e a CD de Misticismo para perceber soma seu Carisma" }
    ] },

  "emergencial": { nome: "Emergencial", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "1×/rodada, ao você ou aliado sofrer dano, 4 PM: lança magia de cura como reação", especial: "emergencial",
    efeitos: [
      { spell: true, suspenso: true, custo: "4", nome: "Cura como reação", gatilho: "encanto-rodada",
        linha: { se: ["cura"], marcar: ["reacaoDeCura"], umaPorRodada: true },
        desc: "1×/rodada: lança a magia de cura como reação ao dano sofrido por você ou por um aliado em alcance curto" }
    ] },

  "encadeado": { nome: "Encadeado", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "1×/cena, ao reduzir inimigo a 0 PV com magia, causa metade do dano a outro inimigo", especial: "encadeado", efeitos: [] },

  "escultor": { nome: "Escultor", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "1 PM: troca área de cone para linha ou vice-versa",
    efeitos: [{ spell: true, custo: "1", linha: { se: ["coneOuLinha"] }, desc: "Cone→linha dobra o comprimento; linha→cone reduz a um terço" }] },

  "frugal": { nome: "Frugal", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magia de resistência contra inimigos: −2 na CD e −2 PM",
    efeitos: [{ spell: true, custo: "-2", linha: { se: ["resistencia"] }, changes: [{ key: "cd", value: "-2" }],
      desc: "−2 na CD da magia e −2 PM no custo" }] },

  "glacial": { nome: "Glacial", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magias de frio: +1 dado do mesmo tipo e deixam vulnerável por 1 rodada",
    efeitos: [{ spell: true, linha: { se: ["dano"], marcar: ["frio"], exata: true }, changes: [{ key: "dano", value: "1d" }], condicao: "vulneravel",
      desc: "Use em magias de frio: +1 dado e os alvos ficam vulneráveis por 1 rodada" }] },

  "imperioso": { nome: "Imperioso", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Ações de comando de magias diminuem em uma categoria", nota: "Lembrete: vale na hora de dar o comando, sem rolagem.", efeitos: [] },

  "implacavel": { nome: "Implacável", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "+2 PM: afeta alvo sem linha de efeito (visto no último turno)", prereqs: ["*"],
    efeitos: [{ spell: true, custo: "2", desc: "Afeta um alvo sem linha de efeito, ainda dentro do alcance" }] },

  "incriminador": { nome: "Incriminador", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "1×/cena, 3 PM: ilusão mostra a magia sendo lançada por outra criatura", efeitos: [
      { spell: true, suspenso: true, custo: "3", nome: "Outra criatura", gatilho: "encanto-cena", linha: { umaPorCena: true },
        desc: "1×/cena: uma ilusão mostra a magia sendo lançada por outra criatura" }
    ] },

  "inflamavel": { nome: "Inflamável", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magias de fogo: +1 dado do mesmo tipo e deixam em chamas",
    efeitos: [{ spell: true, linha: { se: ["dano"], marcar: ["fogo"], exata: true }, changes: [{ key: "dano", value: "1d" }], condicao: "em-chamas",
      desc: "Use em magias de fogo: +1 dado e os alvos ficam em chamas" }] },

  "inquisidor": { nome: "Inquisidor", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magia divina contra não-devoto: +1 na CD (+2 com Devoto Fiel)", especial: "inquisidor",
    efeitos: [
      { spell: true, seConhece: false, suspenso: true, nome: "Contra não devoto", changes: [{ key: "cd", value: "1" }],
        linha: { se: ["divina", "resistencia"], marcar: ["soDivina"] },
        desc: "+1 na CD de magia divina contra quem não é devoto da divindade" },
      { spell: true, seConhece: true, suspenso: true, nome: "Contra não devoto", changes: [{ key: "cd", value: "2" }],
        linha: { se: ["divina", "resistencia"], marcar: ["soDivina"] },
        desc: "+2 na CD de magia divina contra quem não é devoto da divindade (Devoto Fiel)" }
    ] },

  "insistente": { nome: "Insistente", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Efeitos aplicados só ao lançar valem também para a 2ª rodada da magia", nota: "Lembrete: na segunda rodada da magia, some de novo os efeitos que valeram ao lançar.", efeitos: [] },

  "khalmyrita": { nome: "Khalmyrita", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magia de efeito variável: escolha o valor médio em vez de rolar", conflita: ["nimbico"],
    efeitos: [{ spell: true, suspenso: true, linha: { se: ["variavel"] }, desc: "Usa a média dos dados em vez de rolar" }] },

  "majestoso": { nome: "Majestoso", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "+1 na CD para resistir a magias arcanas (+2 com a habilidade Magias)", prereqs: ["*"], especial: "majestoso",
    efeitos: [
      { spell: true, seConhece: false, linha: { se: ["arcana", "resistencia"] }, changes: [{ key: "cd", value: "1" }],
        desc: "+1 na CD de magias arcanas" },
      { spell: true, seConhece: true, linha: { se: ["arcana", "resistencia"] }, changes: [{ key: "cd", value: "2" }],
        desc: "+2 na CD de magias arcanas (habilidade Magias)" }
    ] },

  "nimbico": { nome: "Nímbico", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Magia variável: rola novamente dados (perde 1 PM por par obtido)", conflita: ["khalmyrita"], especial: "nimbico", efeitos: [] },

  "pulverizante": { nome: "Pulverizante", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "2 PM: desintegra criatura reduzida a 0 PV pela magia", prereqs: ["*"], conflita: ["contido"],
    especial: "pulverizante", efeitos: [] },

  "retaliador": { nome: "Retaliador", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "+1 na CD da próxima magia por 10 pontos de dano evitados com RD de magia sua", efeitos: [
      { spell: true, suspenso: true, aumenta: true, nome: "Dano evitado", changes: [{ key: "cd", value: "1" }],
        linha: { se: ["dano", "resistencia"] },
        desc: "+1 na CD para cada 10 pontos de dano evitados pela RD de uma magia sua (até o fim do seu próximo turno)" }
    ] },

  "sanguessuga": { nome: "Sanguessuga", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Inimigo falhou na resistência contra sua magia: você recebe 10 PV temporários", especial: "sanguessuga", efeitos: [] },

  "traicoeiro": { nome: "Traiçoeiro", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "Se a magia hostil afeta um aliado, todas as criaturas afetadas sofrem −2 na resistência", efeitos: [
      { spell: true, suspenso: true, nome: "Atinge um aliado", changes: [{ key: "cd", value: "2" }],
        linha: { se: ["resistencia"], marcar: ["aliadoEInimigo"] },
        desc: "Com um aliado entre os afetados, todos sofrem −2 no teste de resistência (entra como +2 na CD)" }
    ] },

  "verdugo": { nome: "Verdugo", tipo: "encanto", cats: ["esoterico"], fonte: "HA p.261",
    beneficio: "1ª vez na cena que reduz inimigo a 0 PV com magia: +1 de dano por dado até o fim da cena",
    efeitos: [{ spell: true, nome: "Execução", linha: { se: ["dano"] }, changes: [{ key: "dano", value: "d*1", mode: 0 }],
      opcional: true, desc: "+1 de dano por dado até o fim da cena, depois de reduzir um inimigo a 0 PV com magia deste esotérico" }] },

  /* ---------------- Acessórios — HA ---------------- */
  "aconchegante": { nome: "Aconchegante", tipo: "encanto", cats: ["vestuario", "acessorio"], fonte: "HA p.263",
    beneficio: "Melhora o descanso em uma categoria",
    nota: "Lembrete: some a categoria na hora de descansar.", efeitos: [] },

  "ajudante": { nome: "Ajudante", tipo: "encanto", cats: ["ferramenta", "acessorio"], fonte: "HA p.263",
    beneficio: "+2 no bônus de perícia fornecido pela ferramenta", escolhePericia: true,
    efeitos: [{ skill: true, changes: [{ key: "roll", value: "2" }],
      desc: "+2 na rolagem da perícia da ferramenta" }] },

  "autoritario": { nome: "Autoritário", tipo: "encanto", cats: ["vestuario", "acessorio"], fonte: "HA p.263",
    beneficio: "+2 em Intimidação e +2 na CD de efeitos de medo",
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.inti.bonus", value: "2" }], desc: "+2 em Intimidação" },
      cdContra("Medo", "de um efeito de medo", 2)
    ] },

  "compacto": { nome: "Compacto", tipo: "encanto", cats: ["geral", "acessorio"], fonte: "HA p.263",
    beneficio: "O equipamento não ocupa espaços", especial: "compacto", efeitos: [] },

  "imaculado": { nome: "Imaculado", tipo: "encanto", cats: ["vestuario", "acessorio"], fonte: "HA p.263",
    beneficio: "+2 em Diplomacia e +2 na CD de Aparência Inofensiva e similares",
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.dipl.bonus", value: "2" }], desc: "+2 em Diplomacia" },
      { poder: true, itensFixos: ["Aparência Inofensiva", "Presença Aristocrática"], suspenso: false, changes: [{ key: "cd", value: "2" }],
        desc: "+2 na CD de Aparência Inofensiva e Presença Aristocrática" }
    ] },

  "insinuante": { nome: "Insinuante", tipo: "encanto", cats: ["vestuario", "acessorio"], fonte: "HA p.263",
    beneficio: "+2 em Enganação e +2 na CD de efeitos mentais",
    efeitos: [
      { passivo: true, changes: [{ key: "system.pericias.enga.bonus", value: "2" }], desc: "+2 em Enganação" },
      cdContra("Efeito mental", "de um efeito mental", 2)
    ] },

  "ligeiro": { nome: "Ligeiro", tipo: "encanto", cats: ["geral", "acessorio"], fonte: "HA p.263",
    beneficio: "Pode ser vestido ou removido como ação livre", nota: "Lembrete: vista ou remova o item como ação livre.", efeitos: [] },

  "prontidao": { nome: "Prontidão", tipo: "encanto", cats: ["geral", "acessorio"], fonte: "HA p.263",
    beneficio: "Em alcance curto, empunhar/guardar o item é ação livre", nota: "Lembrete: empunhar ou guardar o item é ação livre.", efeitos: [] }
};

/* ================================================================== */
/* MATERIAIS ESPECIAIS                                                */
/* precos por categoria de item; 0 = raro (não vendido; edite o custo)*/
/* ================================================================== */

/**
 * Cada material tem uma VARIANTE por categoria de item (arma, armadura
 * leve, armadura pesada, escudo, esotérico), com benefício e efeitos
 * próprios. A variante é escolhida automaticamente pela categoria do
 * item e pode ser trocada na aba; o material só aparece na lista para
 * itens que tenham uma variante possível. Efeitos com `variantes` só
 * valem nas variantes listadas (sem a chave, valem em todas).
 */
export const MATERIAIS = {
  "aco-rubi": { nome: "Aço-Rubi", fonte: "T20 p.165",
    precos: { arma: 6000, armaduraLeve: 3000, armaduraPesada: 6000, escudo: 3000, esoterico: 6000 },
    beneficio: "Arma: ignora 10 de RD e a imunidade a crítico de lefeu. Armadura/escudo: 25% (leves/escudos) ou 50% (pesadas) de ignorar dano extra de crítico/furtivo. Esotérico: magias ignoram 10 de RD de lefeu",
    variantes: {
      arma: { beneficio: "Ignora 10 de RD e a imunidade a acertos críticos de lefeu" },
      armaduraLeve: { beneficio: "25% de chance de ignorar o dano extra de acertos críticos e ataques furtivos" },
      armaduraPesada: { beneficio: "50% de chance de ignorar o dano extra de acertos críticos e ataques furtivos" },
      escudo: { beneficio: "25% de chance de ignorar o dano extra de acertos críticos e ataques furtivos" },
      esoterico: { beneficio: "Suas magias ignoram 10 de RD de lefeu" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "ignoraRD", value: "10" }] },
      { variantes: ["armaduraLeve", "escudo"], passivo: true, changes: [FORTIFICACAO(25)], desc: "Fortificação 25%" },
      { variantes: ["armaduraPesada"], passivo: true, changes: [FORTIFICACAO(50)], desc: "Fortificação 50%" }
    ] },

  "adamante": { nome: "Adamante", fonte: "T20 p.165",
    precos: { arma: 3000, armaduraLeve: 6000, armaduraPesada: 18000, escudo: 6000, esoterico: 3000 },
    beneficio: "Arma: dano +1 passo. Armadura/escudo: RD 2 (leves/escudos) ou 5 (pesadas). Esotérico: +1 PM para rerrolar 1s no dano",
    variantes: {
      arma: { beneficio: "Dano +1 passo" },
      armaduraLeve: { beneficio: "RD 2" },
      armaduraPesada: { beneficio: "RD 5" },
      escudo: { beneficio: "RD 2" },
      esoterico: { beneficio: "+1 PM ao lançar magia para rolar novamente os 1s do dano" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "passos", value: "1", mode: 0 }] },
      { variantes: ["armaduraLeve", "escudo"], passivo: true, changes: [RD("dano", 2)] },
      { variantes: ["armaduraPesada"], passivo: true, changes: [RD("dano", 5)] }
    ] },

  "gelo-eterno": { nome: "Gelo Eterno", fonte: "T20 p.165",
    precos: { arma: 600, armaduraLeve: 1500, armaduraPesada: 3000, escudo: 1500, esoterico: 3000 },
    beneficio: "Arma: +2 de dano por frio. Armadura/escudo: redução de fogo 5/10. Esotérico: rerrola 1s no dano de frio",
    variantes: {
      arma: { beneficio: "+2 de dano de frio" },
      armaduraLeve: { beneficio: "Redução de fogo 5" },
      armaduraPesada: { beneficio: "Redução de fogo 10" },
      escudo: { beneficio: "Redução de fogo 5" },
      esoterico: { beneficio: "Rola novamente os 1s no dano de frio das suas magias" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "dano", value: "2[frio]" }] },
      { variantes: ["armaduraLeve", "escudo"], passivo: true, changes: [RD("fogo", 5)] },
      { variantes: ["armaduraPesada"], passivo: true, changes: [RD("fogo", 10)] }
    ] },

  "madeira-tollon": { nome: "Madeira Tollon", fonte: "T20 p.166",
    precos: { arma: 1500, escudo: 1500, esoterico: 1500 },
    beneficio: "Arma: conta como mágica para RD; habilidades de ataque custam −1 PM. Escudo/esotérico: resistência a magia +2",
    variantes: {
      arma: { beneficio: "Conta como mágica para RD; habilidades de ataque custam −1 PM (aplicável mais de uma vez)" },
      escudo: { beneficio: "Resistência a magia +2" },
      esoterico: { beneficio: "Resistência a magia +2" }
    },
    efeitos: [
      { variantes: ["arma"], custo: "-1", aumenta: true,
        desc: "Reduz em −1 PM cada habilidade de ataque usada junto (aplique uma vez por habilidade)" },
      resistirA("Magia", "magia", 2, { variantes: ["escudo", "esoterico"] })
    ] },

  "materia-vermelha": { nome: "Matéria Vermelha", fonte: "T20 p.166",
    precos: { arma: 1500, armaduraLeve: 6000, armaduraPesada: 18000, escudo: 6000, esoterico: 3000 },
    beneficio: "Arma: +1d6 de dano, mas você perde 1 PV a cada acerto (lefou imunes). Impõe −2 em perícias de Carisma (exceto Intimidação)",
    variantes: {
      arma: { beneficio: "+1d6 de dano, mas você perde 1 PV a cada acerto (lefou imunes). −2 em perícias de Carisma (exceto Intimidação)" },
      armaduraLeve: { beneficio: "−2 em perícias de Carisma (exceto Intimidação)" },
      armaduraPesada: { beneficio: "−2 em perícias de Carisma (exceto Intimidação)" },
      escudo: { beneficio: "−2 em perícias de Carisma (exceto Intimidação)" },
      esoterico: { beneficio: "−2 em perícias de Carisma (exceto Intimidação)" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "dano", value: "1d6" }], desc: "Você perde 1 PV a cada acerto" },
      { passivo: true, nome: "Penalidade de Carisma",
        // Um só modificador de Carisma cobre todas as perícias do atributo (e
        // as que vierem de homebrew); a Intimidação, que fica de fora da
        // penalidade, recebe +2 para zerar a conta.
        changes: [
          { key: "system.modificadores.pericias.atr.car", mode: 2, value: "-2" },
          { key: "system.pericias.inti.bonus", mode: 2, value: "2" }
        ],
        desc: "−2 em perícias de Carisma (exceto Intimidação)" }
    ] },

  "mitral": { nome: "Mitral", fonte: "T20 p.166",
    precos: { arma: 1500, armaduraLeve: 1500, armaduraPesada: 12000, escudo: 1500, esoterico: 3000 },
    beneficio: "Ocupa −1 espaço. Arma: +1 na margem de ameaça. Armadura/escudo: penalidade −2 (pesadas aplicam até 2 de Des). Esotérico: +2 PM para +2 na CD",
    variantes: {
      arma: { beneficio: "Ocupa −1 espaço; +1 na margem de ameaça" },
      armaduraLeve: { beneficio: "Ocupa −1 espaço; penalidade de armadura −2" },
      armaduraPesada: { beneficio: "Ocupa −1 espaço; penalidade de armadura −2 e aplica até 2 de Destreza na Defesa" },
      escudo: { beneficio: "Ocupa −1 espaço; penalidade de armadura −2" },
      esoterico: { beneficio: "Ocupa −1 espaço; +2 PM ao lançar magia para +2 na CD" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "criticoM", value: "-1" }] },
      { variantes: ["armaduraLeve", "armaduraPesada", "escudo"], passivo: true,
        changes: [{ key: "system.attributes.defesa.pda", value: "2" }], desc: "Reduz a penalidade de armadura em 2" },
      { variantes: ["esoterico"], spell: true, custo: "2", opcional: true,
        changes: [{ key: "cd", value: "2" }], desc: "+2 PM ao lançar a magia para +2 na CD" }
    ] },

  "casco-de-monstro": { nome: "Casco de Monstro", fonte: "AA p.399",
    precos: { arma: 750, armaduraLeve: 750, armaduraPesada: 6000, escudo: 750, esoterico: 6000 },
    beneficio: "Arma: conta como primitiva para Armamento da Natureza. Armadura/escudo: penalidade −1. Esotérico: RD 5 após lançar magia",
    variantes: {
      arma: { beneficio: "Conta como arma primitiva para Armamento da Natureza" },
      armaduraLeve: { beneficio: "Penalidade de armadura −1" },
      armaduraPesada: { beneficio: "Penalidade de armadura −1" },
      escudo: { beneficio: "Penalidade de armadura −1" },
      esoterico: { beneficio: "RD 5 após lançar uma magia" }
    },
    efeitos: [{ variantes: ["armaduraLeve", "armaduraPesada", "escudo"], passivo: true,
      changes: [{ key: "system.attributes.defesa.pda", value: "1" }], desc: "Reduz a penalidade de armadura em 1" }] },

  "lanajuste": { nome: "Lanajuste", fonte: "AA p.400",
    precos: { arma: 3000, armaduraLeve: 1500, armaduraPesada: 600, escudo: 3000, esoterico: 1500 },
    beneficio: "Arma: ignora penalidades de combate submerso. Armadura/escudo: redução de corte 5/10. Esotérico: rerrola 1s em dano de corte",
    variantes: {
      arma: { beneficio: "Ignora as penalidades de combate submerso" },
      armaduraLeve: { beneficio: "Redução de corte 5" },
      armaduraPesada: { beneficio: "Redução de corte 10" },
      escudo: { beneficio: "Redução de corte 5" },
      esoterico: { beneficio: "Rola novamente os 1s no dano de corte das suas magias" }
    },
    efeitos: [
      { variantes: ["armaduraLeve", "escudo"], passivo: true, changes: [RD("corte", 5)] },
      { variantes: ["armaduraPesada"], passivo: true, changes: [RD("corte", 10)] }
    ] },

  "prata": { nome: "Prata", fonte: "AA p.400",
    precos: { arma: 3000, armaduraLeve: 1500, armaduraPesada: 600, escudo: 400, esoterico: 1500 },
    beneficio: "Arma: +2 de dano contra espíritos e mortos-vivos, considerada mágica contra eles. Pode combinar com outro material",
    variantes: {
      arma: { beneficio: "+2 de dano contra espíritos e mortos-vivos, considerada mágica contra eles. Pode combinar com outro material" },
      armaduraLeve: { beneficio: "Item de prata (pode combinar com outro material)" },
      armaduraPesada: { beneficio: "Item de prata (pode combinar com outro material)" },
      escudo: { beneficio: "Item de prata (pode combinar com outro material)" },
      esoterico: { beneficio: "Item de prata (pode combinar com outro material)" }
    },
    efeitos: [{ variantes: ["arma"], changes: [{ key: "dano", value: "2" }],
      opcional: true, desc: "Use somente contra espíritos e mortos-vivos" }] },

  "couraca-de-kaiju": { nome: "Couraça de Kaiju", fonte: "AA p.400",
    precos: {}, raro: true,
    beneficio: "Arma: dano +1 passo; 2 PM ignora efeitos que reduzem dano. Armadura: RD 10/20 contra tudo (mágico)",
    variantes: {
      arma: { beneficio: "Dano +1 passo; 2 PM: o ataque ignora efeitos que reduzem dano" },
      armaduraLeve: { beneficio: "RD 10 contra tudo (exceto dano mágico)" },
      armaduraPesada: { beneficio: "RD 20 contra tudo (exceto dano mágico)" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "passos", value: "1", mode: 0 }] },
      { variantes: ["arma"], nome: "Ignorar redução de dano", custo: "2",
        changes: [{ key: "ignoraRD", value: "999" }],
        desc: "O ataque ignora efeitos que reduzem dano" },
      { variantes: ["armaduraLeve"], passivo: true, changes: [RD("dano", 10)] },
      { variantes: ["armaduraPesada"], passivo: true, changes: [RD("dano", 20)] }
    ] },

  "couro-de-bulette": { nome: "Couro de Bulette", fonte: "AA p.400",
    precos: {}, raro: true,
    beneficio: "Armadura: deslocamento de escavação e redução de ácido 5/10. Esotérico: rerrola 1s em dano de ácido",
    variantes: {
      armaduraLeve: { beneficio: "Deslocamento de escavação e redução de ácido 5" },
      armaduraPesada: { beneficio: "Deslocamento de escavação e redução de ácido 10" },
      esoterico: { beneficio: "Rola novamente os 1s no dano de ácido das suas magias" }
    },
    efeitos: [
      { variantes: ["armaduraLeve"], passivo: true, changes: [RD("acido", 5)] },
      { variantes: ["armaduraPesada"], passivo: true, changes: [RD("acido", 10)] }
    ] },

  "cristal-de-sol": { nome: "Cristal de Sol", fonte: "AA p.400",
    precos: {}, raro: true,
    beneficio: "Arma (corte/perfuração): +2 de dano por fogo. Armadura: resistência a frio com dois dados. Esotérico: 1 PM deixa em chamas",
    variantes: {
      arma: { beneficio: "+2 de dano de fogo (armas de corte ou perfuração)" },
      armaduraLeve: { beneficio: "Testes de resistência contra frio com dois dados" },
      armaduraPesada: { beneficio: "Testes de resistência contra frio com dois dados" },
      esoterico: { beneficio: "+1 PM ao lançar magia de fogo: os alvos ficam em chamas" }
    },
    efeitos: [
      { variantes: ["arma"], changes: [{ key: "dano", value: "2[fogo]" }] },
      { variantes: ["armaduraLeve", "armaduraPesada"], skill: true, periciaFixa: ["fort", "refl", "vont"], suspenso: true, linha: {}, nome: "Frio",
        changes: [{ key: "roll", value: "kh", mode: 0 }], desc: "Rola dois dados e usa o melhor no teste de resistência contra frio" },
      // Mesmo formato da Inflamável (esotérico): condição anexada ao uso da magia
      { variantes: ["esoterico"], spell: true, custo: "1", opcional: true, condicao: "em-chamas",
        desc: "Use em magias de fogo: +1 PM e os alvos ficam em chamas" }
    ] },

  "pena-de-kraken": { nome: "Pena de Kraken", fonte: "AA p.400",
    precos: {}, raro: true,
    beneficio: "Arma: acerto crítico aumenta o dano em dois passos (antes de multiplicar). Armadura: atacantes que erram perdem 5/10 PV",
    variantes: {
      arma: { beneficio: "Acerto crítico aumenta o dano da arma em dois passos (antes de multiplicar)", especial: "kraken" },
      armaduraLeve: { beneficio: "Quem erra um ataque corpo a corpo contra você perde 5 PV" },
      armaduraPesada: { beneficio: "Quem erra um ataque corpo a corpo contra você perde 10 PV" }
    },
    especial: "kraken", efeitos: [] },

  "quitina-razza": { nome: "Quitina Razza", fonte: "AA p.401",
    precos: {}, raro: true,
    beneficio: "Arma: dados máximos do dano básico explodem (role um dado extra a cada máximo). Armadura: +Percepção e Defesa",
    variantes: {
      arma: { beneficio: "Os dados do dano básico explodem nos resultados máximos" },
      armaduraLeve: { beneficio: "Bônus em Percepção e na Defesa" },
      armaduraPesada: { beneficio: "Bônus em Percepção e na Defesa" }
    },
    efeitos: [{ variantes: ["arma"], changes: [{ key: "dano", value: "x", mode: 0 }],
      desc: "O dado de dano básico explode em resultados máximos" }] }
};

/* ------------------------------------------------------------------ */
/* Variantes de material                                              */
/* ------------------------------------------------------------------ */

export const VARIANTES = {
  arma: "Arma",
  armaduraLeve: "Armadura leve",
  armaduraPesada: "Armadura pesada",
  escudo: "Escudo",
  esoterico: "Esotérico"
};

/**
 * Variantes possíveis de um material. Homebrews antigos (sem
 * `variantes`) valem nas categorias em que têm preço.
 */
export function variantesDoMaterial(def) {
  if (def?.variantes) return Object.keys(def.variantes).filter(v => VARIANTES[v]);
  const comPreco = Object.keys(def?.precos ?? {}).filter(v => VARIANTES[v]);
  return comPreco.length ? comPreco : Object.keys(VARIANTES);
}

/** Variante escolhida automaticamente pela categoria do item. */
export function varianteInicial(def, item) {
  const possiveis = variantesDoMaterial(def);
  const cat = categoriaMaterialDoItem(item);
  return possiveis.includes(cat) ? cat : possiveis[0];
}

/** O material tem variante para a categoria deste item? */
export function materialServeNoItem(def, item) {
  return variantesDoMaterial(def).includes(categoriaMaterialDoItem(item));
}

/** Título dos efeitos no item (v14): o tipo da entrada. */
export function rotuloDoTipo(tipo) {
  return { melhoria: "Melhoria", encanto: "Encanto", material: "Material Especial" }[tipo] ?? "Melhoria";
}

export function beneficioDaVariante(def, variante) {
  return def?.variantes?.[variante]?.beneficio ?? def?.beneficio ?? "";
}

export function precoDaVariante(def, variante) {
  return Number(def?.precos?.[variante]) || 0;
}

/* ================================================================== */
/* Ícones                                                             */
/* ================================================================== */

export const ICONES = {
  melhoria: "icons/skills/trades/smithing-anvil-silver-red.webp",
  encanto: "icons/magic/symbols/runes-star-pentagon-blue.webp",
  material: "icons/commodities/metal/ingot-stamped-silver.webp"
};

/* ================================================================== */
/* Conversão: entrada do catálogo → dados de ActiveEffect             */
/* ================================================================== */

/**
 * Monta os ActiveEffects de uma entrada do catálogo.
 * @param {string} key         chave da entrada
 * @param {object} entrada     definição (catálogo ou homebrew)
 * @param {string} entradaId   id da instância no item
 * @param {Item} item          o item que recebe (para efeitos especiais)
 * @param {object} opcoes      { pericia: "luta" } — escolhas do usuário
 */
/** Valores dos marcadores {arma}, {ator} e {objeto} nos nomes dos efeitos. */
function contextoDeNomes(item) {
  return {
    arma: item.name,
    ator: item.actor?.name ?? "seu portador",
    objeto: item.type === "arma" ? "arma" : "item"
  };
}

/** Id da condição no sistema ("em-chamas" do catálogo → "emchamas"). */
function idCondicao(c) {
  return String(c).replace(/-/g, "");
}

/** Rótulo de uma perícia pela chave (é o que "Itens específicos" compara). */
function rotuloPericia(chave) {
  return CONFIG.T20?.pericias?.[chave]?.label ?? chave;
}

/**
 * Monta os ActiveEffects de uma entrada do catálogo.
 * @param {string} key         chave da entrada
 * @param {object} entrada     definição (catálogo ou homebrew)
 * @param {string} entradaId   id da instância no item
 * @param {Item} item          o item que recebe (para efeitos especiais)
 * @param {object} opcoes      escolhas do usuário para esta instância:
 *   { pericia, alvos: [nomes de poderes/magias], variante }
 *
 * Campos extras do formato de efeito (além dos do cabeçalho):
 *   poder: true            → efeito de uso nos poderes do ator
 *   restritoAEscolha       → só vale nos poderes/magias escolhidos na aba
 *   periciaFixa: "ladi"    → efeito de perícia restrito a essa perícia (ou lista)
 *   itensFixos: ["Luz"]    → só vale nos poderes/magias com esses nomes
 *   seConhece: bool        → só existe se o personagem já tem (ou não tem)
 *                            o poder ou a magia do encanto (CONHECE)
 *   linha: { se, marcar }  → quando a linha aparece na janela de uso e quando
 *                            já vem marcada (encantos-janela.mjs); com
 *                            `exata`, fora desses casos vem desmarcada
 *                            (vazia: aparece sempre que o item está em uso)
 *   acao: true             → não vai para o item: sai pelo botão direito
 *                            (ACOES, em encantos-regras.mjs)
 *   suspenso: bool         → força o estado inicial (marcado/desmarcado)
 *   nomeExato              → usa `nome` sem o prefixo da entrada
 *   aumenta                → aplicável várias vezes no diálogo de uso
 *   modelo: "id"           → efeito oferecido no chat para aplicar (fica
 *                            suspenso no item, como o sistema exige)
 *   aplicaModelo: "id"     → ao usar, oferece o modelo no cartão do chat
 *   aplicaNoUsuario: "id"  → ao usar, aplica o modelo direto no usuário
 *   rolagemExtra           → rola uma fórmula à parte no cartão do ataque
 *   gatilho                → dispara uma automação ao ser usado
 */
export function montarEfeitosAE(key, entrada, entradaId, item, opcoes = {}) {
  const lista = [];
  const catsItem = categoriasDoItem(item);
  const ctx = contextoDeNomes(item);
  const efeitos = entrada.efeitos ?? [];
  const img = ICONES[entrada.tipo] ?? ICONES.melhoria;

  // v14 (padrão do Tormenta20 1.6): materiais com variantes (arma, armadura
  // leve…) descrevem só a variante deste item, sem o aviso "(substitui o
  // bônus de Certeira)" — ele é para quem escolhe na aba; o módulo já
  // suprime a entrada substituída. No v13 a descrição segue como sempre foi.
  const v14 = ehV14();
  const beneficio = v14
    ? beneficioDaVariante(entrada, opcoes.variante).replace(/\s*\(substitui[^)]*\)/i, "")
    : entrada.beneficio;
  /* v14: a janela de uso mostra a descrição de cada linha. O benefício da
   * entrada resume tudo ("+1d6 de fogo; 1×/rodada, 2 PM: …"), e a parte
   * ativa já tem linha própria: a primeira fica só com o que ela faz. */
  const textoDe = ef => ef.desc
    ?? (v14 && efeitos.length > 1 && ef === efeitos[0] ? beneficio.split(/;\s/)[0] : beneficio);
  const tipo = rotuloDoTipo(entrada.tipo);

  /* Nome de efeito passivo ou temporário (o que fica na ficha ou no token).
   * v13: "Guarda", ou "Corrosiva — ácido persistente".
   * v14: "Melhoria: Guarda"; o nome próprio do efeito entra entre parênteses —
   * "Encanto: Corrosiva (ácido persistente)" — sem repetir o nome da entrada.
   * Efeitos de uso no v14 seguem outro padrão (abaixo). */
  const nomeDe = (ef) => {
    const proprio = ef.nome ? preencherMarcadores(ef.nome, ctx) : "";
    if (!v14) {
      if (!proprio) return entrada.nome;
      return ef.nomeExato ? proprio : `${entrada.nome} — ${proprio}`;
    }
    let sub = proprio.startsWith(entrada.nome) ? proprio.slice(entrada.nome.length) : proprio;
    sub = sub.replace(/^[\s:—–-]+/, "").replace(/^\((.*)\)$/, "$1").trim();
    return sub ? `${tipo}: ${entrada.nome} (${sub})` : `${tipo}: ${entrada.nome}`;
  };

  for (const ef of efeitos) {
    if (!!ef.acao !== !!opcoes.acoes) continue;
    if (ef.soCats && !ef.soCats.some(c => catsItem.includes(c))) continue;
    if (ef.variantes && opcoes.variante && !ef.variantes.includes(opcoes.variante)) continue;
    // Restrito a poderes/magias escolhidos: sem escolha, o efeito valeria
    // para TODOS (o sistema trata "Itens específicos" vazio como "todos").
    if (ef.restritoAEscolha && !opcoes.alvos?.length) continue;

    const nome = nomeDe(ef);

    // Condições viram changes { key: "condicao", mode: CUSTOM } no mesmo
    // efeito de uso — o sistema aplica a condição oficial pelo chat.
    const condicoes = ef.condicao ? (Array.isArray(ef.condicao) ? ef.condicao : [ef.condicao]) : [];
    const changes = [
      ...(ef.changes ?? []).map(c => ({
        key: c.key, value: String(c.value), mode: c.mode ?? 2, priority: c.priority ?? 0
      })),
      ...condicoes.map(c => ({ key: "condicao", value: idCondicao(c), mode: 0, priority: 0 }))
    ];

    // Gatilho de modelo: o sistema puxa, pelo nome, o efeito suspenso do
    // item para os botões de "aplicar efeito" do cartão do chat.
    if (ef.aplicaModelo) {
      const modelo = efeitos.find(m => m.modelo === ef.aplicaModelo);
      if (modelo) changes.push({ key: "efeito", value: nomeDe(modelo), mode: 0, priority: 0 });
    }

    const nomesCond = condicoes.map(c => CONDICOES[c] ?? c).join(", ");
    const descCond = nomesCond ? ` Aplica: ${nomesCond}.` : "";
    // v14: um parágrafo só — o cartão do chat do Tormenta20 1.6 lê a
    // descrição com innerText num elemento solto, que junta parágrafos sem
    // espaço — e só o efeito, porque o título já diz de onde ele vem.
    const description = v14
      ? `<p>${preencherMarcadores(textoDe(ef), ctx)}.${descCond}</p>`
      : `<p>${preencherMarcadores(ef.desc ?? entrada.beneficio, ctx)}.${descCond}</p><p><em>${entrada.nome} (${entrada.fonte ?? "homebrew"})</em></p>`;

    const extras = {};
    if (ef.gatilho) extras.gatilho = ef.gatilho;
    if (ef.rolagemExtra) extras.rolagemExtra = ef.rolagemExtra;
    if (ef.aplicaNoUsuario) extras.aplicaNoUsuario = ef.aplicaNoUsuario;
    if (ef.linha) extras.linha = ef.linha;
    if (temMarcadores(ef.nome) || (ef.aplicaModelo && temMarcadores(efeitos.find(m => m.modelo === ef.aplicaModelo)?.nome))) {
      extras.nomeDinamico = true;
    }

    /* Modelo: o efeito que o cartão do chat oferece para aplicar em
     * alguém. O sistema só o encontra se estiver SUSPENSO no item (e, se
     * for de uso, com duração de cena). A duração, o estado e as mudanças
     * reais da cópia são acertados ao montar o cartão (rolagem.mjs), pois
     * o sistema mistura nelas as mudanças de outros efeitos do ataque. */
    if (ef.modelo) {
      const uso = !!ef.modeloUso;
      const mf = ef.modeloFlags ?? {};
      const duracao = ef.modeloDuracao ?? { rounds: 1 };
      /* `naoSuspenso`: o modelo fica destravado no item sem virar um efeito
       * de verdade. Marcado como "de uso" e sem duração de cena, ele fica de
       * fora das DUAS listas que o sistema percorre para montar o cartão
       * (nem a dos ativos, nem a dos suspensos), e `transfer: false` o mantém
       * longe do ator. O efeito de uso que o chama continua achando ele pelo
       * nome, que é o caminho que o sistema usa de qualquer jeito. */
      const solto = !!ef.naoSuspenso;
      lista.push({
        name: nome, img, origin: item.uuid, description, changes,
        disabled: !solto,
        transfer: false,
        duration: !uso && duracao !== "cena" ? { rounds: Number(duracao.rounds) || 1 } : {},
        flags: {
          tormenta20: {
            onuse: solto || uso,
            durationScene: !solto && (uso || duracao === "cena"),
            self: false,
            upgrade: `hayd-${key}`,
            ...(mf.attack ? { attack: true } : {}),
            ...(mf.spell ? { spell: true } : {}),
            ...(mf.power ? { power: true } : {})
          },
          [MODULO]: {
            entradaId, key, alvo: "item",
            modelo: ef.modelo,
            modeloUso: uso,
            changesModelo: changes,
            duracaoModelo: duracao,
            suspensoNoAlvo: !!ef.suspensoNoAlvo,
            expiraAoSofrerDano: !!ef.expiraAoSofrerDano,
            ...extras
          }
        }
      });
      continue;
    }

    const passivo = !!ef.passivo;
    const skill = !!ef.skill;
    const magia = !!ef.spell;
    const poder = !!ef.poder;

    /* Efeitos passivos, de perícia (skill), de magia (spell), de poder e
     * riders de ataque (ef.ataque: aplicam-se aos ataques do usuário, ex.:
     * uma armadura que adiciona dano de ácido às armas) precisam viver NO
     * ATOR — o motor do sistema só os enxerga lá. Efeitos de uso do
     * próprio item (dano/condição da própria arma) ficam no item. */
    const rider = !!ef.ataque;
    const alvoAtor = passivo || skill || magia || poder || rider;

    /* Efeitos situacionais (só valem sob certa condição — "somente
     * contra construtos", "em manobras", crítico…) ou com custo em PM
     * vêm SUSPENSOS: aparecem desmarcados na janela de configuração de
     * uso e o jogador habilita quando se aplica. Passivos e de perícia
     * (Aprimorado, restrito à sua perícia) ficam ativos por padrão.
     * `suspenso` no catálogo força o estado. */
    const temCusto = ef.custo !== undefined && ef.custo !== "";
    const suspenso = ef.suspenso ?? (!passivo && !skill && (!!ef.opcional || temCusto));

    const dados = {
      name: nome,
      img,
      // origin = uuid do item, como o próprio sistema faz ao criar efeitos
      // de upgrade. Sem isso, ef.sourceName fica nulo e o motor de rolagem
      // aplica o dmgStep (aumento de passo) na parte errada do dano.
      origin: item.uuid,
      description,
      changes,
      disabled: passivo ? false : suspenso,
      transfer: false,
      flags: {
        tormenta20: {
          onuse: !passivo,
          durationScene: !!ef.cena,
          upgrade: `hayd-${key}`,
          self: !alvoAtor,
          ...(skill ? { skill: true } : {}),
          ...(magia ? { spell: true } : {}),
          ...(poder ? { power: true } : {}),
          ...(rider ? { attack: true } : {}),
          ...(ef.aumenta ? { aumenta: true } : {}),
          ...(temCusto ? { custo: String(ef.custo) } : {})
        },
        [MODULO]: { entradaId, key, alvo: alvoAtor ? "ator" : "item", ...extras }
      }
    };

    if (ef.condicaoLivre) {
      dados.duration = { rounds: ef.rodadas ?? 1 };
      /* v14: condição livre (Polida) é um efeito "de alvo" como os das magias
       * do sistema — sem uso, ativo, temporário e fora da ficha — que o
       * cartão do chat oferece ao usar o item. */
      if (v14) {
        dados.flags.tormenta20.onuse = false;
        dados.flags.tormenta20.self = false;
        dados.disabled = false;
        dados.flags[MODULO].alvo = "item";
      }
    }

    /* "Itens específicos" (flags.tormenta20.items): o efeito só aparece
     * no diálogo de uso dos itens com esses nomes, separados por ";".
     * Vale para a perícia escolhida (Aprimorado, Ajudante…), para a
     * perícia fixa (Discreto → Ladinagem) e para os poderes/magias
     * escolhidos na aba (Devotado, Sombria, Horrenda…). */
    if (ef.restritoAEscolha) {
      dados.flags.tormenta20.items = opcoes.alvos.join(";");
    } else if (skill && ef.periciaFixa) {
      dados.flags.tormenta20.items = [ef.periciaFixa].flat().map(rotuloPericia).join(";");
    } else if (ef.itensFixos) {
      dados.flags.tormenta20.items = ef.itensFixos.join(";");
    } else if (skill && opcoes.pericia) {
      const rotulo = rotuloPericia(opcoes.pericia);
      if (!ef.nomeExato) dados.name = `${nome} (${rotulo})`;
      dados.flags.tormenta20.items = rotulo;
    }

    /* v14: efeito de uso no padrão do Tormenta20 1.6 — o título diz o tipo
     * ("Melhoria", "Encanto", "Material Especial") e a descrição começa pelo
     * nome da entrada e diz o que o efeito faz ("Pungente: +2 em testes de
     * ataque"). O nome próprio do efeito e a perícia vêm junto do nome. */
    if (v14 && dados.flags.tormenta20.onuse) {
      // O nome da entrada já abre a linha: sai de dentro do nome próprio
      // ("Ocultar arma (Discreto): Adaga" → "Discreto — Ocultar arma").
      const proprio = ef.nome
        ? preencherMarcadores(ef.nome.split(` (${entrada.nome})`)[0], ctx) : "";
      const rotuloPer = skill && opcoes.pericia && !ef.periciaFixa ? rotuloPericia(opcoes.pericia) : "";
      const base = proprio.startsWith(entrada.nome) ? proprio : [entrada.nome, proprio].filter(Boolean).join(" — ");
      const nomeCompleto = [base, rotuloPer].filter(Boolean).join(" — ");
      const texto = `${preencherMarcadores(textoDe(ef), ctx)}.${descCond}`;
      dados.name = tipo;
      dados.description = `<p>${nomeCompleto}: ${texto}</p>`;
    }

    lista.push(dados);
  }
  return lista;
}

/* ================================================================== */
/* Acesso unificado (catálogo + homebrews do mundo)                   */
/* ================================================================== */

let _homebrews = () => [];
/** Registrado por homebrew.mjs para evitar dependência circular. */
export function registrarFonteHomebrew(fn) { _homebrews = fn; invalidarCatalogo(); }

let _overrides = () => ({});
/** Registrado por editor.mjs: { [key]: { efeitos?, especialDesabilitado? } } */
export function registrarFonteOverrides(fn) { _overrides = fn; invalidarCatalogo(); }

/* ------------------------------------------------------------------ */
/* Cache do catálogo unificado                                        */
/*                                                                    */
/* Mesclar catálogo + homebrews + overrides custa ~190 cópias de      */
/* objeto. Antes isso rodava a CADA obterEntrada()/obterMelhorias() — */
/* dezenas de vezes por render da aba e por adição de melhoria. Agora */
/* o resultado (e um índice key→def) é montado uma vez e reaproveitado*/
/* até que homebrews/overrides mudem (ver invalidarCatalogo).         */
/* ------------------------------------------------------------------ */

let _cache = null;
let _versao = 0;

/** Descarta o catálogo memoizado. Chamado quando as settings mudam. */
export function invalidarCatalogo() {
  _cache = null;
  _versao++;
}

/**
 * Contador incrementado a cada invalidação. Consumidores (a aba) usam
 * como chave de cache para saber se o que derivaram ainda vale.
 */
export function versaoCatalogo() {
  return _versao;
}

/** Aplica o override do GM (se houver) sobre a definição base de uma entrada. */
export function aplicarOverride(key, def, overrides = null) {
  if (!def) return def;
  const ov = (overrides ?? _overrides())[key];
  if (!ov) return def;
  const out = { ...def };
  if (Array.isArray(ov.efeitos)) out.efeitos = ov.efeitos;
  if (ov.beneficio) out.beneficio = ov.beneficio;
  if (ov.especialDesabilitado && out.especial) out.especial = null;
  out._overridden = true;
  return out;
}

function montarCatalogo() {
  const overrides = _overrides() ?? {};
  const homebrews = _homebrews() ?? [];

  const porTipo = { melhoria: {}, encanto: {}, material: {} };
  for (const hb of homebrews) {
    if (porTipo[hb.tipo]) porTipo[hb.tipo][hb.key] = hb;
  }

  const indice = new Map();
  const mesclar = (tabela, extra) => {
    const out = {};
    for (const [k, def] of Object.entries(tabela)) out[k] = aplicarOverride(k, def, overrides);
    for (const [k, def] of Object.entries(extra)) out[k] = aplicarOverride(k, def, overrides);
    // A ordem de busca do obterEntrada original era melhoria → encanto →
    // material; preservada aqui porque o primeiro a registrar vence.
    for (const [k, def] of Object.entries(out)) if (!indice.has(k)) indice.set(k, def);
    return out;
  };

  const melhorias = mesclar(MELHORIAS, porTipo.melhoria);
  const encantos = mesclar(ENCANTOS, porTipo.encanto);
  const materiais = mesclar(MATERIAIS, porTipo.material);

  return { melhorias, encantos, materiais, indice };
}

function catalogo() {
  return (_cache ??= montarCatalogo());
}

export function obterMelhorias() { return catalogo().melhorias; }
export function obterEncantos() { return catalogo().encantos; }
export function obterMateriais() { return catalogo().materiais; }

export function obterEntrada(key) {
  return catalogo().indice.get(key) ?? null;
}

/** Definição base (sem override), para o botão "Restaurar padrão" do editor. */
export function obterEntradaBase(key) {
  const hb = _homebrews().find(h => h.key === key);
  return MELHORIAS[key] ?? ENCANTOS[key] ?? MATERIAIS[key] ?? hb ?? null;
}

/**
 * Todas as entradas base (catálogo + homebrews), para listar no editor.
 * Memoizada junto do catálogo: a lista do editor é remontada a cada tecla
 * digitada na busca, e recriar ~190 objetos por tecla travava o campo.
 */
export function obterTodasEntradas() {
  const cache = catalogo();
  if (cache.todas) return cache.todas;

  const todas = [];
  for (const [key, def] of Object.entries(MELHORIAS)) todas.push({ key, ...def, grupo: "Melhoria" });
  for (const [key, def] of Object.entries(ENCANTOS)) todas.push({ key, ...def, grupo: "Encanto" });
  for (const [key, def] of Object.entries(MATERIAIS)) todas.push({ key, ...def, tipo: "material", grupo: "Material" });
  for (const hb of _homebrews()) {
    const grupo = hb.tipo === "melhoria" ? "Melhoria (homebrew)" : hb.tipo === "encanto" ? "Encanto (homebrew)" : "Material (homebrew)";
    todas.push({ ...hb, grupo });
  }
  cache.todas = todas;
  return todas;
}

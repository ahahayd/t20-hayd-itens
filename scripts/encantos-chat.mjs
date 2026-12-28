/**
 * t20-hayd-itens | encantos-chat.mjs
 * Encantos que acontecem em volta de uma rolagem:
 *  - no cartão do ataque: Veloz (ataque extra) e Brumosa (camuflagem);
 *  - no cartão da magia: Sanguessuga, Abafador, Encadeado e Caridoso;
 *  - reações, no cartão de quem atacou: Égide, Zeloso, Refletor, Reflexiva e
 *    Anulador; no cartão do dano sofrido: Emergencial e Estígio;
 *  - Relampejante e Replicante, no cartão do ataque corpo a corpo (encantos-acao.mjs);
 *  - ao receber uma condição: Resiliente e Purificador deixam repetir o teste.
 *
 * Só vê os botões quem é dono do personagem que reage (e o Mestre).
 */

import { MODULO } from "./catalogo.mjs";
import { definirEstado, dadosDoItem, registroAtivo } from "./efeitos.mjs";
import { gastarPM } from "./automacoes.mjs";
import { cartaoHTML, esc, listaHTML, postar } from "./mensagens.mjs";
import { ehV14, eventoComJanela, opcoesDeRoll } from "./versao.mjs";
import {
  confirmarLimite, dadosDeEfeito, encantoDoAtor, encantoDoItem, limiteGasto, marcarLimite, porCamuflagem,
  responderSustentacao
} from "./encantos-uso.mjs";
import { marcarPeca, relampejanteLigado, removerDoAlvo, revides, rolarLabaredas } from "./encantos-acao.mjs";
import { caixa, mesmoAndar, porUuid, tokenDoAtor, tokensDoMapa } from "./encantos-mapa.mjs";
import { comCondicao, comReacaoDeCura } from "./encantos-janela.mjs";
import {
  REPETE, acerta, adjacentes, ataqueADistancia, chaveDaRodada, condicaoCoberta, conhece, custoContraMagia,
  custoVeloz, dadosPares, danoDepoisDe, emAlcanceCurto, magiaBenefica, maiorTemporario, quadrosEntre, resumoDaMagia
} from "./encantos-regras.mjs";

const { DialogV2 } = foundry.applications.api;

const COM_DISTANCIA = ["egide"];
const CONTRA_MAGIA = {
  refletor: { nome: "Refletor", verbo: "Refletir", icone: "fa-solid fa-arrows-turn-to-dots" },
  reflexiva: { nome: "Reflexiva", verbo: "Refletir", icone: "fa-solid fa-arrows-turn-to-dots" },
  anulador: { nome: "Anulador", verbo: "Anular", icone: "fa-solid fa-ban" }
};
const REACOES = [...COM_DISTANCIA, "zeloso", "replicante", ...Object.keys(CONTRA_MAGIA)];
/** Quem devolve ou ignora dano precisa saber o que já entrou. */
const DEVOLVE = ["egide", "replicante"];

/** Reação é coisa de agora: cartão antigo reaberto não oferece nada. */
const RECENTE = 15 * 60 * 1000;
const recente = mensagem => Date.now() - mensagem.timestamp < RECENTE;

/* ------------------------------------------------------------------ */
/* Marcas na mensagem (no cliente de quem rolou)                      */
/* ------------------------------------------------------------------ */

/** Item do cartão que está sendo publicado; posto por rolagem.mjs. */
let _cartao = null;
/** Arma do ataque extra em andamento (Veloz). */
let _ataqueExtra = null;

export async function comCartao(item, fn) {
  _cartao = item;
  try { return await fn(); }
  finally { _cartao = null; }
}

/** Camuflagem não atrapalha a Caçadora, da arma ou da munição disparada. */
function ignoraCamuflagem(arma, municao) {
  return !!encantoDoItem(arma, "cacadora") || !!(municao && registroAtivo(municao, "cacadora"));
}

export function aoPreCriarMensagem(mensagem, userId, municaoDaArma) {
  if (userId !== game.user.id || !_cartao) return;
  const { real, sistema, tipo, aplicados } = _cartao;
  if (tipo === "equipamento") return marcarPeca(mensagem, real, aplicados);
  if (!["arma", "magia"].includes(tipo)) return;
  const usados = new Set(aplicados.map(({ efeito }) => efeito.flags?.[MODULO]?.key));
  const ator = real?.actor;
  const marcas = {};

  if (tipo === "arma") {
    if (_ataqueExtra === real.id) marcas.ataqueExtra = true;
    if (ignoraCamuflagem(real, municaoDaArma(real))) marcas.ignoraCamuflagem = true;
    if (usados.has("vampirica")) marcas.vampirica = true;
  } else {
    marcas.custo = Number(String(mensagem.content).match(/chat-spend-mana[^>]*value="(\d+)"/)?.[1]) || 0;
  }

  // Só vale guardar os alvos se alguém no mapa tem com que reagir.
  const alvos = [...game.user.targets].map(t => t.document);
  if (alvos.length && tokensDoMapa().some(t => relampejanteLigado(t.actor) || REACOES.some(k => encantoDoAtor(t.actor, k)))) {
    const meu = tokenDoAtor(ator);
    marcas.alvos = alvos.map(t => ({
      uuid: t.uuid,
      ...(tipo === "arma"
        ? { distancia: ataqueADistancia(sistema.proposito, meu ? quadrosEntre(caixa(meu), caixa(t)) : 0) }
        : {})
    }));
    marcas.tipo = tipo;
    if (tipo === "magia") Object.assign(marcas, { circulo: Number(sistema.circulo) || 1, nome: real.name });
    if (meu) marcas.autor = meu.uuid;
  }
  if (Object.keys(marcas).length) mensagem.updateSource({ [`flags.${MODULO}.encantos`]: marcas });
}

/* ------------------------------------------------------------------ */
/* Cartão do ataque                                                   */
/* ------------------------------------------------------------------ */

const temRolagem = (mensagem, tipo) => (mensagem.rolls ?? []).some(r => r.options?.type === tipo && !r.options?.haydExtra);

/** Quanto do dano rolado no cartão é deste tipo. */
export function danoDoTipo(mensagem, tipo) {
  const rolagem = (mensagem.rolls ?? []).find(r => r.options?.type === "damage" && !r.options?.haydExtra);
  return (rolagem?.terms ?? []).reduce((soma, t) => soma + (t.options?.flavor === tipo ? Number(t.total) || 0 : 0), 0);
}

async function curarVampirica(ator, quanto) {
  if (typeof ator.applyDamageV2 !== "function") return false;
  const cura = await new Roll(`${quanto}[curapv]`, {}, { type: "damage", title: "Vampírica" }).evaluate();
  await ator.applyDamageV2(cura, -1);
  return true;
}

/** Botões da arma, para juntar aos outros do cartão. `fonte` acha o encanto na arma ou na munição. */
export function botoesDoAtaque(mensagem, item, fonte, botao) {
  const saida = [];
  const marcas = mensagem.flags?.[MODULO]?.encantos ?? {};
  const veloz = encantoDoItem(item, "veloz");
  if (veloz && !marcas.ataqueExtra && temRolagem(mensagem, "attack")) {
    const custo = custoVeloz(conhece(item.actor.items, { tipo: "poder", nome: "Ataque Extra" }));
    saida.push(botao("fa-solid fa-angles-right", `Veloz: ataque extra (${custo} PM)`, () => ataqueExtra(item, veloz.reg.id, custo)));
  }
  const trevas = marcas.vampirica ? danoDoTipo(mensagem, "trevas") : 0;
  if (trevas) {
    saida.push(botao("fa-solid fa-heart-circle-plus", `Vampírica: acertei, recuperar ${trevas} PV`, () => curarVampirica(item.actor, trevas)));
  }
  const brumosa = fonte("brumosa");
  if (brumosa && registroAtivo(brumosa, "brumosa") && encantoLigadoEm(brumosa, item, "brumosa")) {
    saida.push(botao("fa-solid fa-smog", "Brumosa: acertei, camuflagem", () => receberCamuflagem(item)));
  }
  return saida;
}

/** Na munição não há o que equipar: vale a arma estar em uso. */
const encantoLigadoEm = (dono, arma, key) => (dono === arma ? !!encantoDoItem(arma, key) : !!registroAtivo(dono, key));

export async function ataqueExtra(item, entradaId, custo) {
  const ator = item.actor;
  if (!(await confirmarLimite(item, entradaId, "rodada", "Veloz"))) return false;
  const pm = ator.system.attributes.pm;
  if ((Number(pm.value) || 0) + (Number(pm.temp) || 0) < custo) {
    ui.notifications.warn(`${ator.name} não tem PM suficientes para o ataque extra.`);
    return false;
  }
  _ataqueExtra = item.id;
  let mensagem = null;
  try { mensagem = await item.roll(opcoesDeRoll()); }
  finally { _ataqueExtra = null; }
  // Janela fechada sem atacar: nada foi gasto.
  if (!mensagem) return false;
  await gastarPM(ator, custo);
  await marcarLimite(item, entradaId, "rodada");
  return true;
}

export async function receberCamuflagem(item) {
  const ator = item.actor;
  const antigos = ator.effects.filter(e => e.flags?.[MODULO]?.key === "brumosa" && e.flags[MODULO].ateOTurnoDe).map(e => e.id);
  if (antigos.length) {
    // Acertou de novo: só renova até o próximo turno.
    await ator.updateEmbeddedDocuments("ActiveEffect",
      antigos.map(_id => ({ _id, [`flags.${MODULO}.desde`]: chaveDaRodada(game.combat) })));
    return true;
  }
  const camuflagemPosta = await porCamuflagem(ator);
  await ator.createEmbeddedDocuments("ActiveEffect", [dadosDeEfeito({
    nome: "Brumosa: camuflagem leve", img: "icons/magic/air/fog-gas-smoke-dense-gray.webp",
    texto: "Ataques contra você têm chance de falha por camuflagem leve, até o começo do seu próximo turno.",
    rodadas: 1, origem: item.uuid,
    flags: { key: "brumosa", itemId: item.id, ateOTurnoDe: ator.uuid, desde: chaveDaRodada(game.combat), camuflagemPosta }
  })]);
  return true;
}

/* ------------------------------------------------------------------ */
/* Cartão da magia                                                    */
/* ------------------------------------------------------------------ */

export function botoesDaMagia(mensagem, magia, botao) {
  const ator = magia.actor;
  const resumo = resumoDaMagia(magia.system);
  const marcas = mensagem.flags?.[MODULO]?.encantos ?? {};
  const saida = [];
  if (resumo.resistencia) {
    const sangue = encantoDoAtor(ator, "sanguessuga");
    if (sangue) saida.push(botao("fa-solid fa-heart-circle-plus", "Sanguessuga: falhou, +10 PV temp.", () => sugarVida(ator)));
    const abafador = encantoDoAtor(ator, "abafador");
    if (abafador) saida.push(botao("fa-solid fa-volume-xmark", "Abafador: −2 na CD de quem falhou", () => abafar(ator, abafador.item), { reutilizavel: true }));
  }
  if (temRolagem(mensagem, "damage") && resumo.dano) {
    const enc = encantoDoAtor(ator, "encadeado");
    if (enc) saida.push(botao("fa-solid fa-link", "Encadeado: caiu, metade em outro", () => encadear(mensagem, ator, enc)));
  }
  const nimbico = resumo.variavel && temRolagem(mensagem, "damage") ? encantoDoAtor(ator, "nimbico") : null;
  if (nimbico) saida.push(botao("fa-solid fa-dice", "Nímbico: rolar tudo de novo", () => rolarDeNovo(mensagem, ator, nimbico.item)));
  // Com um aliado marcado como alvo, o PM entra sozinho (aposLancar).
  if (marcas.custo >= 1 && magiaBenefica(resumo) && !mensagem.flags?.[MODULO]?.caridoso && encantoDoAtor(ator, "caridoso")) {
    saida.push(botao("fa-solid fa-hand-holding-heart", "Caridoso: ajudei, +1 PM temp.", async () => {
      await receberCaridoso(ator);
      if (mensagem.isOwner) await mensagem.setFlag(MODULO, "caridoso", true);
    }));
  }
  return saida;
}

/** Nímbico: refaz os dados da magia. Os PM dos resultados pares só saem no botão da mensagem. */
async function rolarDeNovo(mensagem, ator, item) {
  for (const antiga of mensagem.rolls.filter(r => r.options?.type === "damage" && !r.options?.haydExtra && r.dice.length)) {
    const titulo = `Nímbico (${item.name})`;
    const nova = await new Roll(antiga.formula, {}, { ...antiga.options, title: titulo, haydExtra: true }).evaluate();
    await nova.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: ator }), whisper: mensagem.whisper,
      ...(ehV14() ? {} : { flavor: titulo }),
      flags: { [MODULO]: { nimbico: { ator: ator.uuid, pm: dadosPares(nova) } } }
    });
  }
  return true;
}

/** Fim da rolagem refeita: quantos PM ela custa e o botão que os gasta. */
export function custoDoNimbico(mensagem, raiz, botao) {
  const { ator: uuid, pm, pago } = mensagem.flags?.[MODULO]?.nimbico ?? {};
  if (!uuid || raiz.querySelector(".hayd-reacoes")) return;
  const ator = porUuid(uuid);
  const texto = !pm ? "Nenhum resultado par: não perde PM." : pago ? `Perdeu ${pago} PM.`
    : pm === 1 ? "1 resultado par: perde 1 PM." : `${pm} resultados pares: perde ${pm} PM.`;
  const div = document.createElement("div");
  div.className = "hayd-reacoes";
  div.append(faixa({
    icone: "fa-solid fa-dice", texto,
    botao: pm && !pago && ator?.isOwner ? botao("fa-solid fa-droplet", `Perder ${pm} PM`, async () => {
      if (!(await gastarPM(ator, pm))) return false;
      if (mensagem.isOwner) await mensagem.setFlag(MODULO, "nimbico.pago", pm);
      return true;
    }) : null
  }));
  (raiz.querySelector(".message-content") ?? raiz).append(div);
}

async function sugarVida(ator) {
  const atual = Number(ator.system.attributes.pv.temp) || 0;
  const novo = maiorTemporario(atual, 10);
  if (novo === atual) ui.notifications.info(`${ator.name} já tem ${atual} PV temporários: valores não acumulam.`);
  else await ator.update({ "system.attributes.pv.temp": novo });
  return true;
}

const receberCaridoso = ator => ator.update({ "system.attributes.pm.temp": (Number(ator.system.attributes.pm.temp) || 0) + 1 });

/** Depois de lançar: Caridoso reconhece sozinho a magia que ajuda um aliado. */
export async function aposLancar(item, mensagem) {
  if (item.type !== "magia" || !mensagem?.id) return;
  const ator = item.actor;
  const custo = mensagem.flags?.[MODULO]?.encantos?.custo ?? 0;
  if (custo < 1 || !magiaBenefica(resumoDaMagia(item.system)) || !encantoDoAtor(ator, "caridoso")) return;
  const meu = tokenDoAtor(ator);
  const ajudou = [...game.user.targets].some(t => t.actor !== ator && t.document.disposition === (meu?.disposition ?? 1));
  if (!ajudou) return;
  await mensagem.setFlag(MODULO, "caridoso", true);
  await receberCaridoso(ator);
  ui.notifications.info(`Caridoso: ${ator.name} recebe 1 PM temporário para a próxima magia.`);
}

/** Tokens de quem falhou: os marcados como alvo ou, sem nenhum, os selecionados. */
function quemFalhou() {
  const alvos = [...game.user.targets];
  return (alvos.length ? alvos : canvas?.tokens?.controlled ?? []).filter(t => t.actor);
}

async function abafar(ator, item) {
  const tokens = quemFalhou();
  if (!tokens.length) {
    ui.notifications.warn("Abafador: marque como alvo quem falhou na resistência.");
    return false;
  }
  const meus = tokens.filter(t => t.actor.isOwner);
  for (const t of meus) await aplicarAbafador(t.actor, ator.uuid, item);
  const outros = tokens.filter(t => !t.actor.isOwner);
  // O jogador não mexe na ficha do inimigo: o Mestre recebe o pedido pronto.
  if (outros.length) {
    const dados = `data-ator="${esc(ator.uuid)}" data-item="${item.id}" data-alvos="${esc(outros.map(t => t.document.uuid).join(";"))}"`;
    await postar(ator, cartaoHTML({
      icone: "fa-solid fa-volume-xmark",
      titulo: `Abafador (${esc(item.name)})`,
      texto: "Falharam na resistência: −2 na CD das habilidades por 1 rodada.",
      corpo: `${listaHTML(outros.map(t => ({ img: t.document.texture?.src, nome: t.document.name })))}
        <div class="hayd-itens-acoes hayd-so-mestre">
          <button type="button" data-hayd-acao="encanto-abafar" ${dados}><i class="fa-solid fa-check"></i> Aplicar nos alvos</button>
        </div>`
    }));
  }
  return true;
}

async function aplicarAbafador(alvo, conjuradorUuid, item) {
  const antigos = alvo.effects.filter(e => e.flags?.[MODULO]?.key === "abafador").map(e => e.id);
  if (antigos.length) await alvo.deleteEmbeddedDocuments("ActiveEffect", antigos);
  // Ameaça tem uma CD só; a do personagem é de cada magia e poder, então o
  // -2 entra (já marcado) na janela de uso deles.
  const porUso = alvo.type === "character";
  await alvo.createEmbeddedDocuments("ActiveEffect", [dadosDeEfeito({
    changes: [{ key: porUso ? "cd" : "system.attributes.cd", value: "-2" }], rodadas: 1, origem: "",
    sistema: porUso ? { onuse: true, spell: true, power: true, self: false } : {},
    nome: "Abafador: −2 na CD", img: "icons/magic/sonic/bell-alarm-red-purple.webp",
    texto: `Habilidades, por 1 rodada (${item?.name ?? "esotérico"}).`,
    flags: { key: "abafador", ateOTurnoDe: conjuradorUuid, desde: chaveDaRodada(game.combat) }
  })]);
}

async function encadear(mensagem, ator, { item, reg }) {
  if (!(await confirmarLimite(item, reg.id, "cena", "Encadeado"))) return false;
  const dano = mensagem.rolls.find(r => r.options?.type === "damage" && !r.options?.haydExtra);
  const metade = Math.floor((Number(dano?.total) || 0) / 2);
  const tipo = dano?.terms?.find(t => t.options?.flavor)?.options.flavor;
  const roll = await new Roll(`${metade}${tipo ? `[${tipo}]` : ""}`, {}, { type: "damage", title: "Encadeado", haydExtra: true }).evaluate();
  await roll.toMessage({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    flavor: `Encadeado (${item.name}): metade de ${dano.total} em outro inimigo dentro do alcance original. Ele faz o mesmo teste de resistência e sofre só o dano.`
  });
  await marcarLimite(item, reg.id, "cena");
  return true;
}

/* ------------------------------------------------------------------ */
/* Reações                                                            */
/* ------------------------------------------------------------------ */

function faixa({ icone, texto, botao = null }) {
  const div = document.createElement("div");
  div.className = "hayd-reacao";
  div.innerHTML = `<i class="${icone}"></i><span>${texto}</span>`;
  if (botao) div.append(botao);
  return div;
}

/** Cartão de ataque ou de magia: o que os alvos (e quem os protege) podem fazer. */
export function reacoesNoCartao(mensagem, card, botao) {
  const marcas = mensagem.flags?.[MODULO]?.encantos;
  if (!marcas?.alvos?.length || !recente(mensagem) || card.querySelector(".hayd-reacoes")) return;
  const faixas = [];
  for (const { uuid, distancia } of marcas.alvos) {
    const alvo = porUuid(uuid);
    if (!alvo?.actor) continue;
    if (marcas.tipo === "arma") {
      if (alvo.actor.isOwner) faixas.push(...(distancia ? egide : corpoACorpo)(mensagem, alvo.actor, botao));
      faixas.push(...zeloso(mensagem, alvo, distancia, botao));
    } else if (alvo.actor.isOwner) {
      faixas.push(...contraMagia(mensagem, marcas, alvo.actor, botao));
    }
  }
  if (!faixas.length) return;
  const div = document.createElement("div");
  div.className = "hayd-reacoes";
  div.append(...faixas);
  card.append(div);
}

/** Primeira rolagem de ataque: { total, natural } ou null. */
function ataqueDe(mensagem) {
  const r = (mensagem.rolls ?? []).find(x => x.options?.type === "attack" || x.dice?.[0]?.faces === 20);
  if (!r) return null;
  return { total: r.total, natural: r.dice?.[0]?.total ?? null };
}

const defesaDe = (ator, distancia) => (Number(ator.system?.attributes?.defesa?.value) || 0)
  + (distancia && encantoDoAtor(ator, "egide") ? 5 : 0);

/** API: Defesa do ator contra um ataque à distância ou corpo a corpo, com a Égide. */
export const defesaContra = (ator, { distancia = false } = {}) => defesaDe(ator, distancia);

function egide(mensagem, ator, botao) {
  const achado = encantoDoAtor(ator, "egide");
  if (!achado) return [];
  const ataque = ataqueDe(mensagem);
  const defesa = defesaDe(ator, true);
  const errou = !!ataque && !acerta({ ...ataque, defesa });
  const veredito = errou ? "<b>erra</b>" : "ainda acerta";
  const gasto = limiteGasto(achado.item, achado.reg.id, "cena");
  return [faixa({
    icone: "fa-solid fa-shield-halved",
    texto: `<b>Égide</b> de ${esc(ator.name)}: Defesa ${defesa} contra este ataque${ataque ? `, ${ataque.total} ${veredito}` : ""}.`,
    // Se já errou, não há dano para ignorar.
    botao: errou ? null : botao("fa-solid fa-shield", gasto ? "Ignorar o dano (já usado na cena)" : "Ignorar o dano (3 PM)",
      () => ignorarDano(mensagem, ator, achado))
  })];
}

/** Tira até `quanto` do dano deste ataque: devolve, se já entrou, ou espera por ele. Devolve o total tirado, ou 0. */
async function descontarDano(mensagem, ator, item, { key, quanto = Infinity, nome, img, texto }) {
  const entrou = danoDepoisDe(_danos.get(ator.uuid), mensagem.timestamp);
  if (entrou.pv || entrou.temp) {
    const pv = ator.system.attributes.pv;
    const nosPv = Math.min(entrou.pv, quanto);
    const nosTemp = Math.min(entrou.temp, quanto - nosPv);
    await ator.update({
      "system.attributes.pv.value": Math.min(pv.max, pv.value + nosPv),
      "system.attributes.pv.temp": (Number(pv.temp) || 0) + nosTemp
    });
    _danos.delete(ator.uuid);
    return nosPv + nosTemp;
  }
  await ator.createEmbeddedDocuments("ActiveEffect", [dadosDeEfeito({
    nome, img, texto,
    changes: [{ key: "system.tracos.resistencias.dano.bonus", value: String(Math.min(quanto, 9999)) }], rodadas: 1, origem: item.uuid,
    flags: { key, itemId: item.id, expiraAoSofrerDano: true, ateOTurnoDe: ator.uuid, desde: chaveDaRodada(game.combat) }
  })]);
  return 0;
}

/** Atacado corpo a corpo: Relampejante e Replicante. */
function corpoACorpo(mensagem, ator, botao) {
  const ataque = ataqueDe(mensagem);
  return revides(ator, {
    autor: porUuid(mensagem.flags[MODULO].encantos.autor),
    tipoDoDano: tipoDoDano(mensagem),
    acertou: ataque ? acerta({ ...ataque, defesa: defesaDe(ator, false) }) : null,
    faixa, botao,
    descontar: async (item, quanto) => {
      const tirou = await descontarDano(mensagem, ator, item, {
        key: "replicante", quanto, nome: `Replicante: −${quanto} no próximo dano`, img: "icons/equipment/chest/breastplate-metal-scaled-grey.webp",
        texto: `Reduz em ${quanto} o dano deste ataque. Some depois do próximo dano.`
      });
      ui.notifications.info(tirou ? `Replicante: ${ator.name} recuperou ${tirou} PV.` : `Replicante: o dano deste ataque será reduzido em ${quanto}.`);
    }
  });
}

/** Tipo da primeira parte do dano rolado no cartão ("corte", "fogo"…). */
function tipoDoDano(mensagem) {
  const rolagem = (mensagem.rolls ?? []).find(r => r.options?.type === "damage" && !r.options?.haydExtra);
  return rolagem?.terms?.find(t => t.options?.flavor)?.options.flavor ?? "";
}

async function ignorarDano(mensagem, ator, { item, reg }) {
  if (!(await confirmarLimite(item, reg.id, "cena", "Égide")) || !(await gastarPM(ator, 3))) return false;
  await marcarLimite(item, reg.id, "cena");
  const tirou = await descontarDano(mensagem, ator, item, {
    key: "egide", nome: "Égide: ignora o próximo dano", img: "icons/magic/defensive/shield-barrier-glowing-triangle-blue.webp",
    texto: "O dano deste ataque à distância não vale. Some depois do próximo dano."
  });
  const texto = tirou ? `O dano deste ataque não valeu: ${tirou} PV devolvidos.` : "O dano deste ataque será ignorado ao ser aplicado.";
  await postar(ator, cartaoHTML({ icone: "fa-solid fa-shield", titulo: `${esc(ator.name)}: Égide (${esc(item.name)})`, texto, nota: "3 PM, uma vez por cena." }));
  return true;
}

function contraMagia(mensagem, marcas, ator, botao) {
  return Object.entries(CONTRA_MAGIA).flatMap(([key, def]) => {
    const achado = encantoDoAtor(ator, key);
    if (!achado) return [];
    const custo = custoContraMagia(key, marcas);
    return [faixa({
      icone: def.icone,
      texto: `<b>${def.nome}</b> de ${esc(ator.name)}`,
      botao: botao(def.icone, `${def.verbo} (${custo} PM)`, async () => {
        if (!(await confirmarLimite(achado.item, achado.reg.id, "rodada", def.nome)) || !(await gastarPM(ator, custo))) return false;
        await marcarLimite(achado.item, achado.reg.id, "rodada");
        const autor = porUuid(marcas.autor)?.name;
        await postar(ator, cartaoHTML({
          icone: def.icone,
          titulo: `${esc(ator.name)}: ${def.nome} (${esc(achado.item.name)})`,
          texto: key === "anulador"
            ? `${esc(marcas.nome)} é anulada.`
            : `${esc(marcas.nome)} volta contra ${esc(autor ?? "quem a lançou")}. A CD e os efeitos são os mesmos, e ${esc(ator.name)} toma as decisões da magia.`,
          nota: `${custo} PM.`
        }));
        return true;
      })
    })];
  });
}

function zeloso(mensagem, alvo, distancia, botao) {
  if (alvo.parent?.id !== canvas?.scene?.id) return [];
  return tokensDoMapa().flatMap(t => {
    if (t.id === alvo.id || !t.actor?.isOwner || t.disposition !== alvo.disposition) return [];
    const achado = encantoDoAtor(t.actor, "zeloso");
    if (!achado || !mesmoAndar(t, alvo) || !adjacentes(caixa(t), caixa(alvo))) return [];
    return [faixa({
      icone: "fa-solid fa-people-arrows",
      texto: `<b>Zeloso</b>: ${esc(t.name)} está ao lado de ${esc(alvo.name)}.`,
      botao: botao("fa-solid fa-people-arrows", "Entrar na frente (1 PM)", async () => {
        if (!(await confirmarLimite(achado.item, achado.reg.id, "rodada", "Zeloso")) || !(await gastarPM(t.actor, 1))) return false;
        await marcarLimite(achado.item, achado.reg.id, "rodada");
        const ataque = ataqueDe(mensagem);
        const defesa = defesaDe(t.actor, distancia);
        const resultado = ataque
          ? `Ataque ${ataque.total} contra Defesa ${defesa}: <b>${acerta({ ...ataque, defesa }) ? "acerta" : "erra"}</b>.`
          : "";
        await postar(t.actor, cartaoHTML({
          icone: "fa-solid fa-people-arrows",
          titulo: `${esc(t.name)} entra na frente de ${esc(alvo.name)}`,
          texto: `${esc(t.name)} passa a ser o alvo do ataque. ${resultado}`,
          nota: `Zeloso (${esc(achado.item.name)}), 1 PM.`
        }));
        return true;
      })
    })];
  });
}

/* ------------------------------------------------------------------ */
/* Dano sofrido: memória da Égide e cura do Emergencial               */
/* ------------------------------------------------------------------ */

/** ator.uuid → [{ depoisDe, pv, temp }], só de quem tem Égide ou Replicante. */
const _danos = new Map();

/** preUpdateActor: quanto vai sair, para todos os clientes saberem. */
export function aoPreAtualizarAtor(ator, mudou, opcoes) {
  const pv = ator.system?.attributes?.pv;
  const novo = foundry.utils.getProperty(mudou, "system.attributes.pv") ?? {};
  if (!pv || (novo.value === undefined && novo.temp === undefined) || !DEVOLVE.some(k => encantoDoAtor(ator, k))) return;
  const perda = { pv: Math.max(0, pv.value - (novo.value ?? pv.value)), temp: Math.max(0, (pv.temp || 0) - (novo.temp ?? pv.temp ?? 0)) };
  if (perda.pv || perda.temp) opcoes.haydDano = perda;
}

export function aoAtualizarAtor(ator, opcoes) {
  if (!opcoes?.haydDano) return;
  const lista = _danos.get(ator.uuid) ?? [];
  // O relógio que vale é o do chat: o dano é "depois" da última mensagem.
  lista.push({ depoisDe: game.messages.contents.at(-1)?.timestamp ?? 0, ...opcoes.haydDano });
  _danos.set(ator.uuid, lista.slice(-10));
}

const ehCartaoDeDano = mensagem => /damage-card damage-health/.test(mensagem.flags?.tormenta20?.cssClass ?? "");

/** Estígio: caiu a 0 PV, uma vez por cena fica com 1. */
function estigio(vitima, botao) {
  const ator = vitima.actor;
  const achado = ator?.isOwner && ator.system.attributes.pv.value <= 0 ? encantoDoAtor(ator, "estigio") : null;
  if (!achado) return [];
  return [faixa({
    icone: "fa-solid fa-heart-pulse",
    texto: `<b>Estígio</b> de ${esc(vitima.name)}`,
    botao: botao("fa-solid fa-heart-pulse", "Ficar com 1 PV (5 PM)", async () => {
      if (ator.system.attributes.pv.value > 0) {
        ui.notifications.info(`${ator.name} já está de pé.`);
        return true;
      }
      if (!(await confirmarLimite(achado.item, achado.reg.id, "cena", "Estígio")) || !(await gastarPM(ator, 5))) return false;
      await marcarLimite(achado.item, achado.reg.id, "cena");
      await ator.update({ "system.attributes.pv.value": 1 });
      return true;
    })
  })];
}

/** Cartão de dano: quem tem Emergencial perto da vítima pode curar na hora, e o Estígio segura quem caiu. */
export function reacoesNoDano(mensagem, raiz, botao) {
  if (!ehCartaoDeDano(mensagem) || !recente(mensagem) || raiz.querySelector(".hayd-reacoes")) return;
  const { scene, token, actor } = mensagem.speaker ?? {};
  if (scene !== canvas?.scene?.id) return;
  const vitima = canvas.scene.tokens.get(token) ?? tokensDoMapa().find(t => t.actorId === actor);
  if (!vitima) return;
  const faixas = estigio(vitima, botao);
  faixas.push(...tokensDoMapa().flatMap(t => {
    if (!t.actor?.isOwner || t.disposition !== vitima.disposition) return [];
    const achado = encantoDoAtor(t.actor, "emergencial");
    if (!achado || !mesmoAndar(t, vitima) || !emAlcanceCurto(caixa(t), caixa(vitima)) || !magiasDeCura(t.actor).length) return [];
    return [faixa({
      icone: "fa-solid fa-kit-medical",
      texto: `<b>Emergencial</b> de ${esc(t.name)}`,
      botao: botao("fa-solid fa-hand-holding-medical", "Curar como reação (+4 PM)", () => curarComoReacao(t.actor, vitima, achado))
    })];
  }));
  if (!faixas.length) return;
  const div = document.createElement("div");
  div.className = "hayd-reacoes";
  div.append(...faixas);
  (raiz.querySelector(".message-content") ?? raiz).append(div);
}

const magiasDeCura = ator => ator.items.filter(i => i.type === "magia" && resumoDaMagia(i.system).cura);

async function curarComoReacao(ator, vitima, { item, reg }) {
  if (!(await confirmarLimite(item, reg.id, "rodada", "Emergencial"))) return false;
  const magias = magiasDeCura(ator);
  let magia = magias[0];
  if (magias.length > 1) {
    const escolha = await DialogV2.prompt({
      window: { title: "Emergencial: qual magia?" },
      content: `<div class="form-group"><label>Magia de cura</label><select name="id" autofocus>${
        magias.map(m => `<option value="${m.id}">${esc(m.name)}</option>`).join("")}</select></div>`,
      ok: { label: "Lançar", callback: (_ev, b) => b.form.elements.id.value }
    }).catch(() => null);
    magia = escolha ? ator.items.get(escolha) : null;
  }
  if (!magia) return false;
  vitima.object?.setTarget(true, { releaseOthers: true });
  // A janela abre com "Cura como reação" marcada: o PM e o limite saem por ela.
  return !!(await comReacaoDeCura(ator, () => magia.roll(opcoesDeRoll())));
}

/* ------------------------------------------------------------------ */
/* Condição aplicada: repetir a resistência                           */
/* ------------------------------------------------------------------ */

const PERICIAS = { fort: "Fortitude", refl: "Reflexos", vont: "Vontade" };

const nomeDaCondicao = (efeito, id) => efeito.name || id;

/** createActiveEffect: um cliente só (o Mestre ativo) oferece a nova chance. */
export async function aoCriarEfeito(efeito) {
  if (game.user !== game.users.activeGM || efeito.disabled) return;
  const ator = efeito.parent;
  if (ator?.documentName !== "Actor" || !efeito.statuses?.size) return;
  // Condição que veio dentro de outra (Atordoado traz Desprevenido) sai com ela.
  if (porUuid(efeito.origin)?.documentName === "ActiveEffect") return;

  if (condicaoCoberta("resiliente", efeito.statuses)) {
    const achado = encantoDoAtor(ator, "resiliente");
    if (achado) await oferecerTeste(ator, efeito, { dono: ator, ...achado, key: "resiliente" });
  }
  if (condicaoCoberta("purificador", efeito.statuses)) {
    const meu = tokenDoAtor(ator);
    const perto = meu ? tokensDoMapa().filter(t => t.actor && t.disposition === meu.disposition && mesmoAndar(t, meu) && emAlcanceCurto(caixa(t), caixa(meu))) : [];
    for (const t of perto) {
      const achado = encantoDoAtor(t.actor, "purificador");
      if (achado) await oferecerAjuda(t.actor, ator, efeito, achado);
    }
  }
}

function botoesDeTeste(ator, item, reg, efeito, key, pago) {
  return Object.entries(PERICIAS).map(([p, nome]) => `<button type="button" data-hayd-acao="encanto-repetir"
      data-ator="${esc(ator.uuid)}" data-item="${item.id}" data-entrada="${reg.id}" data-efeito="${efeito.id}"
      data-chave="${key}" data-pericia="${p}"${pago ? ' data-pago="1"' : ""}>${nome}</button>`).join("");
}

function oferecerTeste(ator, efeito, { item, reg, key, pago = false }) {
  const nome = esc(nomeDaCondicao(efeito));
  return postar(ator, cartaoHTML({
    icone: "fa-solid fa-rotate-left",
    titulo: `${esc(ator.name)}: repetir a resistência contra ${nome}?`,
    texto: pago ? "Role a mesma perícia do primeiro teste." : `Resiliente (${esc(item.name)}): 1 PM, uma vez por efeito.`,
    corpo: `<div class="hayd-itens-acoes">${botoesDeTeste(ator, item, reg, efeito, key, pago)}</div>`
  }));
}

function oferecerAjuda(dono, aliado, efeito, { item, reg }) {
  return postar(dono, cartaoHTML({
    icone: "fa-solid fa-hand-sparkles",
    titulo: `${esc(dono.name)}: purificar ${esc(aliado.name)}?`,
    texto: `Purificador (${esc(item.name)}): ${esc(aliado.name)} repete a resistência contra ${esc(nomeDaCondicao(efeito))}. Uma vez por efeito.`,
    corpo: `<div class="hayd-itens-acoes"><button type="button" data-hayd-acao="encanto-ajudar" data-ator="${esc(dono.uuid)}"
        data-item="${item.id}" data-entrada="${reg.id}" data-aliado="${esc(aliado.uuid)}" data-efeito="${efeito.id}">
        <i class="fa-solid fa-hand-sparkles"></i> Dar outra chance (${REPETE.purificador.custo} PM)</button></div>`
  }));
}

/** Efeitos que cada entrada já tentou cancelar (guarda só os últimos). */
const jaTentou = (item, id, efeitoId) => (dadosDoItem(item).estado[id]?.tentados ?? []).includes(efeitoId);
const anotarTentativa = (item, id, efeitoId) => definirEstado(item, id,
  { tentados: [...(dadosDoItem(item).estado[id]?.tentados ?? []), efeitoId].slice(-20) }, { reconstruir: false });

async function pagarNovaChance(dono, item, entrada, efeitoId, key) {
  if (jaTentou(item, entrada, efeitoId)) {
    ui.notifications.info("Este efeito já teve a segunda chance.");
    return null;
  }
  if (!(await gastarPM(dono, REPETE[key].custo))) return false;
  await anotarTentativa(item, entrada, efeitoId);
  return true;
}

async function ajudarAliado(dono, d) {
  const item = dono.items.get(d.item);
  const aliado = porUuid(d.aliado);
  const efeito = aliado?.effects.get(d.efeito);
  if (!item || !efeito) {
    ui.notifications.info("O efeito já acabou.");
    return true;
  }
  const pagou = await pagarNovaChance(dono, item, d.entrada, efeito.id, "purificador");
  if (pagou !== true) return pagou === null;
  await oferecerTeste(aliado, efeito, { item, reg: { id: d.entrada }, key: "purificador", pago: true });
  return true;
}

/** Teste já pago cuja janela foi fechada: o próximo clique não cobra de novo. */
const _pagos = new Set();

async function repetirTeste(ator, d) {
  const efeito = ator.effects.get(d.efeito);
  if (!efeito) {
    ui.notifications.info("O efeito já acabou.");
    return true;
  }
  const marca = `${d.entrada}:${efeito.id}`;
  if (!d.pago && !_pagos.has(marca)) {
    const item = ator.items.get(d.item);
    const pagou = item ? await pagarNovaChance(ator, item, d.entrada, efeito.id, d.chave) : true;
    if (pagou !== true) return pagou === null;
    _pagos.add(marca);
  }
  const roll = await comCondicao(ator, efeito.statuses, () => ator.rollPericia(d.pericia, { event: eventoComJanela() }));
  if (!roll) return false;
  _pagos.delete(marca);
  await postar(ator, cartaoHTML({
    icone: "fa-solid fa-rotate-left",
    titulo: `${esc(ator.name)} passou contra ${esc(nomeDaCondicao(efeito))}?`,
    corpo: `<div class="hayd-itens-acoes"><button type="button" data-hayd-acao="encanto-cancelar" data-ator="${esc(ator.uuid)}"
      data-efeito="${efeito.id}"><i class="fa-solid fa-check"></i> Passou: remover ${esc(nomeDaCondicao(efeito))}</button></div>`
  }));
  return true;
}

/* ------------------------------------------------------------------ */
/* Botões [data-hayd-acao="encanto-…"]                                */
/* ------------------------------------------------------------------ */

export async function acaoDeEncanto(acao, ator, dados) {
  switch (acao) {
    case "encanto-sustentar":
    case "encanto-soltar": return responderSustentacao(acao, ator, dados);
    case "encanto-repetir": return repetirTeste(ator, dados);
    case "encanto-ajudar": return ajudarAliado(ator, dados);
    case "encanto-labaredas": return rolarLabaredas(ator, dados);
    case "encanto-limpar": return removerDoAlvo(dados);
    case "encanto-cancelar": await ator.effects.get(dados.efeito)?.delete(); return true;
    case "encanto-abafar": {
      const item = ator.items.get(dados.item);
      for (const uuid of String(dados.alvos ?? "").split(";")) {
        const alvo = porUuid(uuid)?.actor;
        if (alvo?.isOwner) await aplicarAbafador(alvo, ator.uuid, item);
        else {
          ui.notifications.warn("Só o Mestre aplica o Abafador nestes alvos.");
          return false;
        }
      }
      return true;
    }
  }
  return false;
}

/**
 * t20-hayd-itens | encantos-janela.mjs
 * As linhas dos encantos na janela de uso. O sistema mostra todos os efeitos
 * de magia em toda magia; aqui as que não servem para a magia em questão
 * somem (Emergencial só na cura, Inquisidor só na divina com resistência) e
 * as que quase sempre valem já vêm marcadas. As de elemento (Inflamável,
 * Chocante, Glacial) vêm marcadas só na magia do elemento delas.
 */

import { MODULO } from "./catalogo.mjs";
import { encantoDoAtor, limiteGasto, marcarLimite, itemEmUso } from "./encantos-uso.mjs";
import { IGNORA_PENALIDADE, condicaoCoberta, linhaDaJanela, resumoDaMagia } from "./encantos-regras.mjs";

/** Reação de cura em andamento (Emergencial): a próxima janela já vem marcada. */
let _reacao = null;

export async function comReacaoDeCura(ator, fn) {
  _reacao = ator.uuid;
  try { return await fn(); }
  finally { _reacao = null; }
}

/** Nova chance contra uma condição: o +5 do Resiliente ou do Purificador já vem marcado. */
let _condicao = null;

export async function comCondicao(ator, statuses, fn) {
  _condicao = { ator: ator.uuid, statuses: [...(statuses ?? [])] };
  try { return await fn(); }
  finally { _condicao = null; }
}

/** Entre os alvos marcados há um aliado e um inimigo de quem lança? */
function aliadoEInimigo(ator) {
  const meu = ator.token ?? ator.getActiveTokens(false, true)[0];
  if (!meu) return false;
  const lados = new Set([...game.user.targets].map(t => t.document.disposition));
  return lados.has(meu.disposition) && lados.size > 1;
}

/** Item que traz o efeito (v14: o pai; v13: o id guardado na marca). */
function donoDoEfeito(efeito, ator) {
  const pai = efeito.parent;
  return pai?.documentName === "Item" ? ator.items.get(pai.id) ?? pai : ator.items.get(efeito.flags?.[MODULO]?.itemId);
}

export function aoRenderizarDialogoUso(app, html) {
  const item = app?.item;
  const ator = item?.actor;
  // O disparo da Conjuradora já vem configurado de quando a magia foi guardada.
  if (!ator || item.flags?.[MODULO]?.disparo || app._haydEncantos) return;
  const form = (html?.[0] ?? html)?.querySelector?.("form");
  if (!form) return;
  app._haydEncantos = true;

  const contexto = {
    ...resumoDaMagia(item.system),
    corpoACorpo: item.type === "arma" && item.system.proposito !== "disparo",
    aliadoEInimigo: aliadoEInimigo(ator),
    reacaoDeCura: _reacao === ator.uuid
  };
  let nossos = false;
  for (const campo of form.querySelectorAll('input[name$=".aplica"]')) {
    const id = campo.name.match(/^aprs\.([^.]+)\.aplica$/)?.[1];
    const efeito = ator.effects.get(id) ?? (item.applicableOnUseEffects ?? []).find(e => e.id === id);
    const m = efeito?.flags?.[MODULO];
    if (!m) continue;
    nossos = true;
    garantirCusto(campo, id);
    if (m.linha) prepararLinha(campo, m, donoDoEfeito(efeito, ator), contexto);
    if (item.type === "pericia" && _condicao?.ator === ator.uuid && condicaoCoberta(m.key, _condicao.statuses)
      && campo.closest("li")?.style.display !== "none") campo.checked = true;
  }
  if (!nossos) return;
  const custo = () => mostrarCusto(form, Number(item.system.ativacao?.custo ?? item.system.custo) || 0);
  custo();
  // O sistema recalcula a cada clique; a conta certa entra logo depois.
  form.addEventListener("click", custo);
}

/**
 * Acrobático e Sombrio: a linha "Penalidade de armadura" do T20 Hayd GMTools
 * vem desmarcada na perícia do encanto. Espera a vez dos outros módulos, porque
 * a linha pode entrar depois deste.
 */
export function dispensarPenalidade(app, html) {
  const item = app?.item;
  const key = item?.type === "pericia" && IGNORA_PENALIDADE[item.id];
  if (!key || app._haydPenalidade || !encantoDoAtor(item.actor, key)) return;
  app._haydPenalidade = true;
  queueMicrotask(() => {
    const caixa = (html?.[0] ?? html)?.querySelector?.(".t20g-penalidade input[type=checkbox]");
    if (!caixa?.checked) return;
    caixa.checked = false;
    caixa.dispatchEvent(new Event("change", { bubbles: true }));
  });
}

function prepararLinha(campo, m, dono, contexto) {
  const { aparece, marcada } = linhaDaJanela(m.linha, contexto);
  const linha = campo.closest("li");
  const caixa = campo.type === "checkbox";
  if (!aparece || !itemEmUso(dono)) {
    linha.style.display = "none";
    if (caixa) campo.checked = false;
    return;
  }
  if (caixa && (marcada || m.linha.exata)) campo.checked = marcada;
  const limite = m.linha.umaPorCena ? "cena" : m.linha.umaPorRodada ? "rodada" : "";
  if (limite && limiteGasto(dono, m.entradaId, limite)) {
    campo.checked = false;
    const aviso = document.createElement("small");
    aviso.className = "hayd-linha-gasta";
    aviso.textContent = limite === "cena" ? "já usado nesta cena" : "já usado nesta rodada";
    linha.querySelector(".item-name")?.append(" ", aviso);
  }
}

/**
 * v13: sem o campo escondido de custo, marcar o efeito estragava a soma e a
 * magia inteira saía de graça.
 */
function garantirCusto(campo, id) {
  const div = campo.closest("div");
  if (!div || div.querySelector("input[type=hidden]")) return;
  const custo = document.createElement("input");
  Object.assign(custo, { type: "hidden", name: `aprs.${id}.custo`, value: "0" });
  div.append(custo);
}

/**
 * Refaz o custo mostrado. A conta do sistema erra: no v13 ignora o custo da
 * própria magia, e no v14 soma duas vezes o que já vinha marcado. (O que ele
 * cobra está certo; só o número da janela não batia.)
 */
function mostrarCusto(form, base) {
  const campo = form.querySelector(".total-cost .cost");
  if (!campo) return;
  let total = base;
  let pago = base > 0;
  for (const input of form.querySelectorAll('input[name$=".aplica"]')) {
    const custo = Number(input.closest("div")?.querySelector("input[type=hidden]")?.value) || 0;
    const vezes = input.type === "checkbox" ? Number(input.checked) : Number(input.value) || 0;
    if (!custo || !vezes) continue;
    total += custo * vezes;
    pago = true;
  }
  campo.value = pago ? Math.max(total, 1) : 0;
}

/** Uso confirmado: gasta o limite dos encantos marcados na janela. */
export async function marcarLinhasUsadas(ator, aplicados) {
  for (const { efeito } of aplicados) {
    const m = efeito.flags?.[MODULO];
    const tipo = { "encanto-cena": "cena", "encanto-rodada": "rodada" }[m?.gatilho];
    const dono = tipo && donoDoEfeito(efeito, ator);
    if (dono) await marcarLimite(dono, m.entradaId, tipo);
  }
}


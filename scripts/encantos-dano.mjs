/**
 * t20-hayd-itens | encantos-dano.mjs
 * Itens com dano próprio (Relampejante, Incandescente, Abissal, Replicante,
 * Flamejante e armadura Espinhosa): uma linha embaixo do item na ficha, como a
 * da munição, para rolar o dano quando quiser. Não gasta PM. A engrenagem troca
 * o dado e o tipo daquele item, e o ajuste vale também no botão direito e nos
 * cartões.
 */

import { MODULO, obterEntrada } from "./catalogo.mjs";
import { definirEstado } from "./efeitos.mjs";
import { danoDaPeca } from "./encantos-acao.mjs";
import { danosDoEncanto, encantoDoItem } from "./encantos-uso.mjs";
import { ACOES, DANOS, USOS } from "./encantos-regras.mjs";
import { esc } from "./mensagens.mjs";

const { DialogV2 } = foundry.applications.api;

const tipos = () => CONFIG.T20?.damageTypes ?? {};

/** "2d6 de eletricidade"; a Força da Espinhosa aparece já em número. */
export function textoDoDano({ formula, tipo }, ator) {
  const dado = Roll.replaceFormulaData(formula, ator?.getRollData?.() ?? {}, { missing: "0" });
  return tipo ? `${dado} de ${String(tipos()[tipo] ?? tipo).toLowerCase()}` : dado;
}

function linhasDoItem(item, editavel) {
  return Object.keys(DANOS).flatMap(key => {
    const achado = encantoDoItem(item, key);
    if (!achado) return [];
    const icone = ACOES[key]?.icone ?? USOS[key]?.icone ?? "fa-solid fa-burst";
    const div = document.createElement("div");
    div.className = "hayd-municao hayd-dano-linha";
    div.innerHTML = `
      <span class="hayd-municao-nome"><span><i class="${icone}"></i> ${esc(obterEntrada(key).nome)}</span></span>
      ${danosDoEncanto(item, key, achado.reg.id).map((d, i) => `<a class="hayd-municao-recarregar" data-rolar="${i}" role="button" tabindex="0"
        data-tooltip="Rolar o dano, sem gastar PM"><i class="fa-solid fa-dice"></i> ${esc(textoDoDano(d, item.actor))}</a>`).join("")}
      ${editavel ? `<a class="hayd-municao-ejetar" data-ajustar role="button" tabindex="0" data-tooltip="Trocar o dano deste item"><i class="fa-solid fa-gear"></i></a>` : ""}`;
    const agir = ev => {
      const alvo = ev.target.closest("[data-rolar], [data-ajustar]");
      if (!alvo) return;
      ev.preventDefault();
      ev.stopPropagation();
      const feito = "rolar" in alvo.dataset
        ? danoDaPeca(item, obterEntrada(key).nome, ACOES[key] ?? {}, danosDoEncanto(item, key, achado.reg.id)[Number(alvo.dataset.rolar)])
        : ajustarDano(item, key, achado.reg.id);
      feito.catch(err => console.error(`${MODULO} | Falha no dano do item`, err));
    };
    div.addEventListener("click", agir);
    div.addEventListener("keydown", ev => { if (ev.key === "Enter" || ev.key === " ") agir(ev); });
    return [div];
  });
}

/** Janela da engrenagem: dado e tipo; vazio volta ao dano do encanto. */
export async function ajustarDano(item, key, entradaId) {
  const padrao = DANOS[key];
  const atuais = danosDoEncanto(item, key, entradaId);
  const linhas = atuais.map((d, i) => `<div class="form-group"><label>Dano${atuais.length > 1 ? ` ${i + 1}` : ""}</label>
    <div class="form-fields"><input type="text" name="formula${i}" value="${esc(d.formula)}" placeholder="${esc(padrao[i][0])}">
      <select name="tipo${i}"><option value="">Sem tipo</option>${Object.entries(tipos()).map(([k, nome]) =>
        `<option value="${k}" ${k === d.tipo ? "selected" : ""}>${esc(nome)}</option>`).join("")}</select></div></div>`).join("");
  const resposta = await DialogV2.wait({
    window: { title: `${obterEntrada(key).nome}: dano (${item.name})` },
    content: linhas,
    buttons: [
      { action: "salvar", label: "Salvar", icon: "fa-solid fa-check", default: true,
        callback: (_ev, b) => padrao.map(([formula], i) => ({
          formula: b.form.elements[`formula${i}`].value.trim() || formula, tipo: b.form.elements[`tipo${i}`].value })) },
      { action: "padrao", label: "Voltar ao padrão", icon: "fa-solid fa-rotate-left", callback: () => [] }
    ],
    rejectClose: false
  }).catch(() => null);
  if (!Array.isArray(resposta)) return false;
  const ruim = resposta.find(d => !Roll.validate(d.formula));
  if (ruim) {
    ui.notifications.warn(`"${ruim.formula}" não é uma rolagem válida.`);
    return false;
  }
  await definirEstado(item, entradaId, { danos: resposta }, { reconstruir: false });
  item.actor.render(false);
  return true;
}

/** Na ficha do personagem e na da ameaça, embaixo do item. */
export function aoRenderizarFichaAtor(app, html) {
  const ator = app.actor;
  const bruto = app.element ?? html;
  const raiz = bruto instanceof HTMLElement ? bruto : bruto?.[0];
  if (!ator?.isOwner || !raiz?.querySelectorAll) return;
  const hayd = !!app.constructor?.FICHA_HAYD;
  const editavel = app.isEditable ?? ator.isOwner;
  for (const li of raiz.querySelectorAll(hayd ? ".hf-item[data-item-id]" : "li.item[data-item-id]")) {
    const item = ator.items.get(li.dataset.itemId);
    // Etiqueta do resumo de equipamento da Ficha Ameaça: não cabe uma linha.
    if (!item?.flags?.[MODULO] || li.classList.contains("ha-chip")) continue;
    if (li.querySelector(".hayd-dano-linha") || li.nextElementSibling?.matches(".hayd-dano-li")) continue;
    const linhas = linhasDoItem(item, editavel);
    if (!linhas.length) continue;
    if (hayd) {
      const alvo = li.querySelector(":scope > .hayd-municao") ?? li.querySelector(".hf-item-linha");
      if (alvo) alvo.after(...linhas);
      else li.append(...linhas);
      continue;
    }
    const envolta = document.createElement("li");
    envolta.className = "hayd-municao-li hayd-dano-li";
    envolta.append(...linhas);
    const municao = li.nextElementSibling;
    (municao?.classList.contains("hayd-municao-li") ? municao : li).after(envolta);
  }
}

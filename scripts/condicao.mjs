/**
 * t20-hayd-itens | condicao.mjs
 * Condições de itens: avariado e destruído (Ameaças de Arton, p. 375).
 *
 * A condição fica em flags[MODULO].condicao. Muda pelo menu do item, pela
 * API ou pelos PV do item (`system.pv`): chegar a 0 destrói, voltar a subir
 * tira a condição. Tudo passa por aoPreAtualizarItem, então desequipar o
 * item destruído vai na mesma gravação que a condição.
 *
 * Flags do item:
 *   condicao          "avariado" | "destruido" | ""
 *   antesDeDestruir   { equipado, slot, pv }: para devolver ao consertar
 */

import { MODULO } from "./catalogo.mjs";
import { ehV14, paraOSistema, eventoComJanela } from "./versao.mjs";
import { escudoDaArma, armaDoEscudo } from "./escudo-arma.mjs";
import { ocultoParaMim, totalDaRolagem, rotuloDaPericia } from "./identificacao.mjs";
import { cartaoHTML, postar, esc } from "./mensagens.mjs";
import {
  AVARIADO, DESTRUIDO, TIPOS_FISICOS, condicaoDe, aoAvariar, condicaoPorPV,
  custoDoConserto, cdDoConserto, oficioDoConserto, debitar, podeReequipar, efeitosDaCondicao
} from "./condicao-regras.mjs";

const CONFIG_ATIVA = "condicoesDeItens";
const VISUAL = {
  [AVARIADO]: { nome: "Avariado", icone: "fa-solid fa-burst" },
  [DESTRUIDO]: { nome: "Destruído", icone: "fa-solid fa-heart-crack" }
};

export function registrarConfiguracao() {
  game.settings.register(MODULO, CONFIG_ATIVA, {
    name: "Itens avariados e destruídos",
    hint: "Item avariado impõe -5 (ataque, Defesa ou perícia). Item que chega a 0 PV, ou é avariado de novo, fica destruído: sai do uso até ser consertado.",
    scope: "world", config: true, type: Boolean, default: true, requiresReload: true
  });
}

function ativo() {
  try { return game.settings.get(MODULO, CONFIG_ATIVA); }
  catch (_e) { return false; }
}

/** A arma vinculada a um escudo segue a condição do escudo. */
const donoDaCondicao = item => escudoDaArma(item) ?? item;

function textoDaCondicao(item, chave) {
  if (chave === DESTRUIDO) return "Não pode ser usado e não concede benefícios até ser consertado.";
  const tipo = item.system?.tipo;
  if (item.type === "arma") return "-5 nos testes de ataque com este item.";
  if (tipo === "escudo") return "-5 na Defesa e nos ataques com este item.";
  if (tipo === "leve" || tipo === "pesada") return "-5 na Defesa.";
  if (tipo === "ferramenta") return "-5 nos testes com esta ferramenta.";
  return "O item tem avarias. Avariado de novo, é destruído.";
}

/** { chave, nome, icone, texto } da condição do item, ou null. */
export function condicaoDoItem(item) {
  if (!item || !ativo()) return null;
  const dono = donoDaCondicao(item);
  const chave = condicaoDe(dono);
  return chave ? { chave, ...VISUAL[chave], texto: textoDaCondicao(dono, chave) } : null;
}

/** Item destruído não é usado: avisa e devolve true. */
export function impedirUso(item) {
  // roll() roda no item da ficha, mas uma cópia sem ficha não tem escudo.
  if (!item?.actor || condicaoDoItem(item)?.chave !== DESTRUIDO) return false;
  ui.notifications.warn(`${item.name}: item destruído. Conserte-o para usar de novo.`);
  return true;
}

/* ------------------------------------------------------------------ */
/* Ganchos                                                            */
/* ------------------------------------------------------------------ */

const usaCasas = () => game.settings.get("tormenta20", "equipmentSlots");
const estaEquipado = (item, casas) => (casas ? !!item.system?.equipado2?.slot : !!item.system?.equipado);

/**
 * Decide a condição e o que ela muda na mesma gravação. `options.danoNoItem`
 * avisa que os PV gravados vêm de dano (manobra Quebrar), o que distingue o
 * item recém-zerado do que nunca teve PV preenchidos.
 */
export function aoPreAtualizarItem(item, mudou, options) {
  if (!ativo() || !TIPOS_FISICOS.includes(item.type) || escudoDaArma(item)) return;
  const { getProperty, setProperty } = foundry.utils;
  const flag = `flags.${MODULO}`;
  const atual = condicaoDe(item);
  const antes = item.system?.pv ?? {};
  const depois = {
    value: getProperty(mudou, "system.pv.value") ?? antes.value,
    max: getProperty(mudou, "system.pv.max") ?? antes.max
  };
  const dano = !!options?.danoNoItem;
  const nova = getProperty(mudou, `${flag}.condicao`)
    ?? condicaoPorPV({ antes, depois, atual, dano });

  const desligado = item.type === "arma" ? 0 : false;
  const temEquipar = "equipado" in (item.system ?? {});
  const desequipar = () => {
    if (!temEquipar) return;
    setProperty(mudou, "system.equipado", desligado);
    if (item.system.equipado2) setProperty(mudou, "system.equipado2.slot", 0);
  };

  if (nova === atual) {
    // Destruído continua fora de uso: a tentativa de equipar é desfeita.
    if (atual !== DESTRUIDO) return;
    if (getProperty(mudou, "system.equipado") || getProperty(mudou, "system.equipado2.slot")) {
      desequipar();
      ui.notifications.warn(`${item.name}: item destruído. Conserte-o para equipar.`);
    }
    return;
  }

  setProperty(mudou, `${flag}.condicao`, nova);
  if (nova === DESTRUIDO) {
    setProperty(mudou, `${flag}.antesDeDestruir`, {
      equipado: item.system?.equipado ?? desligado,
      slot: Number(item.system?.equipado2?.slot) || 0,
      pv: dano || Number(antes.value) > 0
    });
    desequipar();
    return;
  }
  if (atual !== DESTRUIDO || !temEquipar) return;

  const guardado = item.flags?.[MODULO]?.antesDeDestruir;
  if (!guardado?.equipado && !guardado?.slot) return;
  const casas = usaCasas();
  const arma = armaDoEscudo(item);
  const equipados = item.actor?.items.filter(i => i !== item && i !== arma && estaEquipado(i, casas)) ?? [];
  if (!podeReequipar(item, guardado.slot, equipados)) return;
  setProperty(mudou, "system.equipado", guardado.equipado);
  if (item.system.equipado2) setProperty(mudou, "system.equipado2.slot", guardado.slot);
}

export function aoAtualizarItem(item, mudou, userId) {
  if (game.user.id !== userId || !ativo()) return;
  if (!("condicao" in (mudou?.flags?.[MODULO] ?? {}))) return;
  sincronizarCondicao(item).catch(err =>
    console.error(`${MODULO} | Falha ao aplicar a condição do item`, err));
}

/** Item avariado que entra numa ficha leva a penalidade para ela. */
export function aoCriarItem(item, userId) {
  if (game.user.id !== userId || !item.actor || !ativo() || !condicaoDe(item)) return;
  sincronizarCondicao(item).catch(err =>
    console.error(`${MODULO} | Falha ao aplicar a condição do item`, err));
}

/**
 * Efeito da condição criado ou apagado dentro do item: o sistema prepara de
 * novo só o item e deixa vazios o ataque, o dano e o crítico (labels), que
 * dependem do ator. Recalcula o ator em todos os clientes; várias mudanças
 * seguidas viram um redesenho só.
 */
const redesenhos = new Map();
export function aoMudarEfeito(efeito) {
  if (!efeito?.flags?.[MODULO]?.efeitoDaCondicao) return;
  const ator = efeito.parent?.documentName === "Item" ? efeito.parent.actor : null;
  if (!ator) return;
  ator.reset();
  clearTimeout(redesenhos.get(ator.uuid));
  redesenhos.set(ator.uuid, setTimeout(() => {
    redesenhos.delete(ator.uuid);
    ator.render(false);
  }, 30));
}

/** Rótulo da perícia de uma ferramenta, se uma entrada dela já a definiu. */
function periciaDaFerramenta(item) {
  const f = item.flags?.[MODULO] ?? {};
  const chave = [...(f.melhorias ?? []), ...(f.encantos ?? [])].find(r => r.pericia)?.pericia;
  const rotulo = chave ? CONFIG.T20?.pericias?.[chave]?.label : "";
  return rotulo ? game.i18n.localize(rotulo) : "";
}

/** Refaz os efeitos da condição, no item e no ator. Idempotente. */
export async function sincronizarCondicao(item) {
  if (!item || escudoDaArma(item)) return;
  const ator = item.actor;
  const meu = e => e.flags?.[MODULO]?.efeitoDaCondicao;
  const velhosNoItem = [...item.effects].filter(meu).map(e => e.id);
  const velhosNoAtor = ator
    ? [...ator.effects].filter(e => meu(e) && e.flags[MODULO].itemId === item.id).map(e => e.id)
    : [];

  const noItem = [];
  const noAtor = [];
  for (const dados of efeitosDaCondicao(item, { pericia: periciaDaFerramenta(item) })) {
    dados.origin = item.uuid;
    // Mesma divisão dos aprimoramentos (efeitos.mjs): no v14 tudo mora no item.
    if (dados.flags[MODULO].alvo === "item") noItem.push(dados);
    else if (ehV14()) noItem.push({ ...dados, transfer: true });
    else if (ator) {
      dados.flags[MODULO].itemId = item.id;
      noAtor.push(dados);
    }
  }

  if (velhosNoItem.length) await item.deleteEmbeddedDocuments("ActiveEffect", velhosNoItem);
  if (velhosNoAtor.length) await ator.deleteEmbeddedDocuments("ActiveEffect", velhosNoAtor);
  if (noItem.length) await item.createEmbeddedDocuments("ActiveEffect", noItem.map(paraOSistema));
  if (noAtor.length) await ator.createEmbeddedDocuments("ActiveEffect", noAtor);
}

/* ------------------------------------------------------------------ */
/* Ações                                                              */
/* ------------------------------------------------------------------ */

async function definirCondicao(item, nova) {
  item = donoDaCondicao(item);
  if (condicaoDe(item) === nova) return;
  const patch = { [`flags.${MODULO}.condicao`]: nova };
  if (nova === DESTRUIDO && Number(item.system?.pv?.value) > 0) patch["system.pv.value"] = 0;
  await item.update(patch);
  await postar(item.actor, cartaoHTML({
    icone: VISUAL[nova].icone,
    titulo: `${VISUAL[nova].nome}: ${esc(item.name)}`,
    texto: textoDaCondicao(item, nova)
  }));
}

export const avariar = item => definirCondicao(item, aoAvariar(condicaoDe(donoDaCondicao(item))));
export const destruir = item => definirCondicao(item, DESTRUIDO);

const FLAG_CONSERTO = "conserto";
const reais = v => `T$ ${Number(v).toLocaleString("pt-BR")}`;

/** Tira a condição e devolve os PV (se alguém os tinha preenchido). */
function patchDoConserto(item) {
  const pv = item.system?.pv ?? {};
  const temPV = Number(pv.value) > 0 || !!item.flags?.[MODULO]?.antesDeDestruir?.pv;
  return {
    [`flags.${MODULO}.condicao`]: "",
    ...(temPV && Number(pv.max) > 0 ? { "system.pv.value": Number(pv.max) } : {})
  };
}

/** Moedas do ator depois de pagar, ou null com aviso se faltar. Sem bolsa ou sem custo, {}. */
function pagamento(ator, custo) {
  if (!(custo > 0) || !ator?.system?.dinheiro) return {};
  const m = debitar(ator.system.dinheiro, custo);
  if (!m) {
    ui.notifications.warn(`${ator.name} não tem ${reais(custo)} para o conserto.`);
    return null;
  }
  return { "system.dinheiro.tl": m.tl, "system.dinheiro.to": m.to, "system.dinheiro.tp": m.tp, "system.dinheiro.tc": m.tc };
}

/** Janela do conserto: escolhe a perícia do teste ou conserta sem teste. */
export async function consertar(item) {
  item = donoDaCondicao(item);
  if (!condicaoDe(item)) return;
  const ator = item.actor;
  const temBolsa = !!ator?.system?.dinheiro;
  // O preço de um item não identificado não aparece para o jogador.
  const oculto = ocultoParaMim(item);
  const cd = cdDoConserto(item);
  const padrao = oficioDoConserto(item);
  const pericias = Object.entries(ator?.system?.pericias ?? {})
    .map(([chave, dados]) => ({ chave, rotulo: rotuloDaPericia(chave, ator), valor: Number(dados?.value) || 0 }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo, "pt-BR"));
  const opcoes = pericias.map(p => `<option value="${esc(p.chave)}" ${p.chave === padrao ? "selected" : ""}>${esc(p.rotulo)} (${p.valor >= 0 ? "+" : ""}${p.valor})</option>`).join("");
  const ler = (_ev, botao) => ({
    acao: botao.dataset.action,
    pericia: botao.form.elements.pericia?.value ?? "",
    texto: botao.form.elements.custo?.value ?? "0"
  });

  const resposta = await foundry.applications.api.DialogV2.wait({
    window: { title: `Consertar: ${item.name}`, icon: "fa-solid fa-screwdriver-wrench" },
    position: { width: 440 },
    content: `<p>Cada tentativa leva uma hora de trabalho e custa um décimo do preço do item, mesmo se falhar. CD ${cd}.</p>
      ${opcoes ? `<div class="form-group"><label>Perícia</label>
        <div class="form-fields"><select name="pericia">${opcoes}</select></div></div>` : ""}
      ${temBolsa ? `<div class="form-group"><label>Custo (T$)</label>
        <div class="form-fields"><input type="number" name="custo" min="0" step="0.1" value="${oculto ? "" : custoDoConserto(item.system?.preco)}"></div></div>
      <p class="hint">${oculto ? "Combine o custo com o Mestre. " : ""}Sai das moedas de ${esc(ator.name)}. Use 0 se o conserto não custa nada, como o feito por magia.</p>` : ""}`,
    buttons: [
      ...(opcoes ? [{ action: "rolar", label: "Fazer o teste", icon: "fa-solid fa-dice-d20", default: true, callback: ler }] : []),
      { action: "semTeste", label: "Consertar sem teste", icon: "fa-solid fa-screwdriver-wrench", callback: ler }
    ],
    rejectClose: false
  }).catch(() => null);
  if (!resposta?.acao) return;

  if (resposta.texto.trim() === "") return ui.notifications.warn("Informe o custo do conserto (0 se não houver).");
  const custo = Math.max(0, Number(resposta.texto) || 0);
  // Confere as moedas antes da janela de uso; a cobrança vem depois do teste.
  if (!pagamento(ator, custo)) return;

  if (resposta.acao === "semTeste") {
    if (custo > 0) await ator.update(pagamento(ator, custo));
    await item.update(patchDoConserto(item));
    return postar(ator, cartaoHTML({
      icone: "fa-solid fa-screwdriver-wrench",
      titulo: `Consertado: ${esc(item.name)}`,
      texto: custo > 0 ? `Custo: ${reais(custo)}.` : ""
    }));
  }

  const resultado = await ator.rollPericia(resposta.pericia, { event: eventoComJanela(), message: false });
  const total = totalDaRolagem(resultado);
  if (total === null) return; // janela de uso fechada: nada é cobrado
  const moedas = pagamento(ator, custo);
  if (!moedas) return;
  if (custo > 0) await ator.update(moedas);

  const passou = total >= cd;
  const antes = { condicao: condicaoDe(item), pv: Number(item.system?.pv?.value) || 0 };
  if (passou) await item.update(patchDoConserto(item));

  const rolagem = resultado instanceof Roll ? resultado : (resultado?.rolls?.[0] ?? null);
  const rotulo = rotuloDaPericia(resposta.pericia, ator);
  const dados = {
    content: "",
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    flavor: `Consertar: ${esc(rotulo)}`,
    rolls: rolagem ? [rolagem] : [],
    flags: { [MODULO]: { [FLAG_CONSERTO]: { itemUuid: item.uuid, nome: item.name, pericia: rotulo, total, cd, custo, passou, antes } } }
  };
  const modo = game.settings.get("core", ehV14() ? "messageMode" : "rollMode");
  if (ehV14()) ChatMessage.applyMode?.(dados, modo);
  else ChatMessage.applyRollMode(dados, modo);
  return ChatMessage.create(dados);
}

/** Troca o resultado do teste: conserta o item ou devolve o estado de antes. */
async function trocarResultado(mensagem) {
  const dados = mensagem.getFlag(MODULO, FLAG_CONSERTO);
  const item = await fromUuid(dados.itemUuid);
  if (!item?.isOwner) return ui.notifications.warn("O item não está mais disponível.");
  const passou = !dados.passou;
  await item.update(passou ? patchDoConserto(item) : {
    [`flags.${MODULO}.condicao`]: dados.antes.condicao,
    "system.pv.value": dados.antes.pv
  });
  await mensagem.setFlag(MODULO, FLAG_CONSERTO, { ...dados, passou });
}

/** Cartão do teste de conserto; quem pode editar a mensagem troca o resultado. */
export function aoRenderizarMensagem(mensagem, html) {
  const dados = mensagem.getFlag?.(MODULO, FLAG_CONSERTO);
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const conteudo = raiz?.querySelector?.(".message-content");
  if (!dados || !conteudo || conteudo.querySelector(".t20i-conserto-chat")) return;
  // Rolagem secreta: quem não vê a rolagem também não vê o resultado.
  if (!mensagem.isContentVisible) return;
  const bloco = document.createElement("div");
  bloco.className = "t20i-identificar-chat t20i-conserto-chat";
  bloco.innerHTML = `<div class="t20i-identificar-linha"><i class="fa-solid fa-screwdriver-wrench"></i>
      <span>Conserto de <b>${esc(dados.nome)}</b> com ${esc(dados.pericia)}</span><strong class="t20i-identificar-total">${Number(dados.total)}</strong></div>
    <div class="t20i-identificar-estado ${dados.passou ? "ok" : "falha"}"><i class="fa-solid ${dados.passou ? "fa-check" : "fa-xmark"}"></i>
      CD ${Number(dados.cd)}: ${dados.passou ? "item consertado" : "o conserto falhou"}${dados.custo > 0 ? ` <small>(custo: ${reais(dados.custo)})</small>` : ""}</div>
    ${mensagem.isOwner ? `<button type="button" class="t20i-identificar-botao"><i class="fa-solid fa-right-left"></i> Mudar para ${dados.passou ? "falha" : "sucesso"}</button>` : ""}`;
  conteudo.prepend(bloco);
  bloco.querySelector("button")?.addEventListener("click", ev => {
    ev.preventDefault();
    const botao = ev.currentTarget;
    botao.disabled = true;
    trocarResultado(mensagem)
      .catch(err => console.error(`${MODULO} | Falha ao trocar o resultado do conserto`, err))
      .finally(() => { botao.disabled = false; });
  });
}

/* ------------------------------------------------------------------ */
/* Interface                                                          */
/* ------------------------------------------------------------------ */

export function opcoesMenu(item, menuItems, itemDeMenu) {
  if (!ativo() || !item?.isOwner || !TIPOS_FISICOS.includes(item.type)) return;
  const chave = condicaoDoItem(item)?.chave;
  const opcao = (name, icone, fn) => menuItems.push(itemDeMenu({
    name, icon: `<i class="${icone}"></i>`,
    callback: () => fn(item).catch(err => console.error(`${MODULO} | Falha na condição do item`, err))
  }));
  if (!chave) opcao("Marcar como avariado", VISUAL[AVARIADO].icone, avariar);
  if (chave !== DESTRUIDO) opcao("Marcar como destruído", VISUAL[DESTRUIDO].icone, destruir);
  if (chave) opcao("Consertar", "fa-solid fa-screwdriver-wrench", consertar);
}

/** Faixa na ficha do item, com o botão de consertar. */
export function aoRenderizarFichaItem(app, html) {
  const item = app?.item ?? app?.document;
  const condicao = condicaoDoItem(item);
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  if (!condicao || !raiz?.querySelector || raiz.querySelector(".t20i-condicao-faixa")) return;
  const faixa = document.createElement("div");
  faixa.className = `t20i-identificar-faixa t20i-condicao-faixa ${condicao.chave}`;
  faixa.innerHTML = `<span><i class="${condicao.icone}"></i> ${condicao.nome}</span><small>${esc(condicao.texto)}</small>
    ${item.isOwner ? '<button type="button"><i class="fa-solid fa-screwdriver-wrench"></i> Consertar</button>' : ""}`;
  faixa.querySelector("button")?.addEventListener("click", ev => {
    ev.preventDefault();
    consertar(item).catch(err => console.error(`${MODULO} | Falha ao consertar`, err));
  });
  const cabecalho = raiz.querySelector(".sheet-header");
  if (cabecalho) cabecalho.after(faixa);
  else raiz.querySelector("form")?.prepend(faixa);
}

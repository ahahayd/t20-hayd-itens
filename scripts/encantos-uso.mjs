/**
 * t20-hayd-itens | encantos-uso.mjs
 * Encantos que o jogador liga e desliga: Alado, Ancorada, Animado, Ilusório,
 * Etéreo, Cáustica, Incandescente e Relampejante. Ficam no cartão do item, no
 * botão direito dele e na aba Melhorias & Encantos.
 *
 * Ligado, o encanto é um efeito na ficha (com ícone no token). Apagar o
 * efeito por qualquer caminho encerra o uso, e desligar o encanto na aba
 * apaga o efeito. Também ficam aqui os limites (1×/rodada, 1×/cena) e o
 * que acaba no começo do turno.
 */

import { MODULO } from "./catalogo.mjs";
import { dadosDoItem, definirEstado, registroAtivo } from "./efeitos.mjs";
import { especialLigado, gastarPM } from "./automacoes.mjs";
import { condicaoDoItem } from "./condicao.mjs";
import { DESTRUIDO, podeReequipar } from "./condicao-regras.mjs";
import { cartaoHTML, esc } from "./mensagens.mjs";
import { ehV14, itemDeMenu, paraOSistema } from "./versao.mjs";
import { avisarLabaredas } from "./encantos-acao.mjs";
import { USOS, chaveDaCena, chaveDaRodada, danosCom, jaUsado } from "./encantos-regras.mjs";

const { DialogV2 } = foundry.applications.api;

/* ------------------------------------------------------------------ */
/* Encanto em uso                                                     */
/* ------------------------------------------------------------------ */

const usaCasas = () => {
  try { return !!game.settings.get("tormenta20", "equipmentSlots"); }
  catch { return false; }
};

/** Equipado, inteiro e identificado: só assim o encanto oferece ações. */
export function itemEmUso(item) {
  if (!item?.actor || item.flags?.[MODULO]?.naoIdentificado) return false;
  return !item.areEffectsSuppressed && condicaoDoItem(item)?.chave !== DESTRUIDO;
}

/** O encanto do item, ligado na aba e com o item em uso: { lista, reg } ou null. */
export function encantoDoItem(item, key) {
  if (!item?.flags?.[MODULO] || !especialLigado(key)) return null;
  const achado = registroAtivo(item, key);
  return achado && itemEmUso(item) ? achado : null;
}

/** Primeiro item do ator com o encanto valendo: { item, reg } ou null. */
export function encantoDoAtor(ator, key) {
  for (const item of ator?.items ?? []) {
    const achado = encantoDoItem(item, key);
    if (achado) return { item, reg: achado.reg };
  }
  return null;
}

/** Dano próprio do encanto neste item, com o ajuste da engrenagem: [{ formula, tipo }]. */
export const danosDoEncanto = (item, key, entradaId) => danosCom(key, dadosDoItem(item).estado[entradaId]?.danos);

/** Efeito do encanto ligado agora, ou null. */
export function usoLigado(item, entradaId) {
  return item.actor?.effects.find(e => {
    const m = e.flags?.[MODULO];
    return m?.usoDeEncanto && m.itemId === item.id && m.entradaId === entradaId;
  }) ?? null;
}

/* ------------------------------------------------------------------ */
/* Limites                                                            */
/* ------------------------------------------------------------------ */

const chaveAtual = tipo => (tipo === "rodada"
  ? chaveDaRodada(game.combat)
  : chaveDaCena(game.combat, canvas?.scene?.id));

/** Já gastou o uso desta rodada ("rodada") ou desta cena ("cena")? */
export function limiteGasto(item, entradaId, tipo) {
  return jaUsado(dadosDoItem(item).estado[entradaId]?.[`usado_${tipo}`], chaveAtual(tipo));
}

export async function marcarLimite(item, entradaId, tipo) {
  const chave = chaveAtual(tipo);
  if (chave) await definirEstado(item, entradaId, { [`usado_${tipo}`]: chave }, { reconstruir: false });
}

/**
 * Segundo uso no mesmo limite: pergunta em vez de proibir. O módulo não sabe
 * quando o Mestre considera que a cena mudou.
 */
export async function confirmarLimite(item, entradaId, tipo, nome) {
  if (!limiteGasto(item, entradaId, tipo)) return true;
  return !!(await DialogV2.confirm({
    window: { title: nome },
    content: `<p>${esc(nome)} já foi usado ${tipo === "rodada" ? "nesta rodada" : "nesta cena"}. Usar de novo?</p>`
  }).catch(() => false));
}

/* ------------------------------------------------------------------ */
/* Ligar e desligar                                                   */
/* ------------------------------------------------------------------ */

const NOME = (def, item) => `${def.nome} (${item.name})`;

/** Efeito temporário na ficha, com ícone no token. */
export function dadosDeEfeito({ nome, img, texto, changes = [], cena = false, rodadas = 0, origem, sistema = {}, flags = {} }) {
  return paraOSistema({
    name: nome, img, origin: origem,
    description: `<p>${esc(texto)}</p>`,
    changes: changes.map(c => ({ mode: 2, priority: 0, ...c, value: String(c.value) })),
    disabled: false, transfer: false,
    // O ícone no token: no v13 vem de haver um status; no v14, de showIcon.
    statuses: [`hayd-${flags.key ?? "encanto"}`],
    ...(ehV14() ? { showIcon: CONST.ACTIVE_EFFECT_SHOW_ICON.ALWAYS } : {}),
    // No v14 o Foundry apaga sozinho o que vence; quem encerra a rodada aqui é
    // aoAvancarTurno, e o "Encerrar cena" do sistema serve de rede.
    duration: rodadas && !ehV14() ? { rounds: rodadas } : {},
    flags: { tormenta20: { onuse: false, durationScene: !!cena || (ehV14() && rodadas > 0), ...sistema }, [MODULO]: flags }
  });
}

export async function ligarUso(item, key) {
  const def = USOS[key];
  const ator = item.actor;
  const achado = encantoDoItem(item, key);
  if (!def || !ator) return false;
  if (!achado) {
    ui.notifications.warn(`${def.nome}: equipe ${item.name} para usar o encanto.`);
    return false;
  }
  const id = achado.reg.id;
  if (usoLigado(item, id)) return true;
  if (def.umaPorCena && !(await confirmarLimite(item, id, "cena", def.nome))) return false;
  if (!(await gastarPM(ator, def.custo))) return false;

  const flags = {
    usoDeEncanto: true, key, itemId: item.id, entradaId: id, alvo: "ator",
    ...(def.rodadas ? { ateOTurnoDe: ator.uuid, desde: chaveAtual("rodada"), ...(def.primeiraRodada ? { primeiraRodada: true } : {}) } : {})
  };
  if (key === "animado") Object.assign(flags, await soltarEscudo(item));

  // Magia ou poder sustentado: o cartão diz isso no formato do sistema, e um
  // módulo que controle a sustentação assume a cobrança por turno.
  const mensagem = await cartaoDeUso(ator, item, def);
  if (def.sustentada) flags.sustento = mensagem?.id ?? "";
  if (def.umaPorCena) await marcarLimite(item, id, "cena");
  const base = { nome: `${def.nome}: ${def.ativo}`, img: def.img, texto: def.feito, origem: item.uuid };
  // Efeito de uso não aparece no token: o bônus vai num segundo efeito, que cai com o primeiro.
  const separado = !!def.sistema;
  const efeitos = [dadosDeEfeito({
    ...base, changes: separado ? [] : def.changes,
    // v14: sem prazo nenhum, a ficha listaria o que é sustentado entre os passivos.
    cena: def.cena || (ehV14() && def.sustentada), rodadas: def.rodadas, flags
  })];
  if (separado) {
    efeitos.push(dadosDeEfeito({
      ...base, changes: def.changes, sistema: def.sistema, flags: { acompanha: true, key, itemId: item.id, entradaId: id, alvo: "ator" }
    }));
  }
  await ator.createEmbeddedDocuments("ActiveEffect", efeitos);
  return true;
}

function cartaoDeUso(ator, item, def) {
  const custo = [def.custo ? `${def.custo} PM` : "", def.acao].filter(Boolean).join(", ");
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    whisper: ator.hasPlayerOwner ? [] : game.users.filter(u => u.isGM).map(u => u.id),
    content: cartaoHTML({
      icone: def.icone,
      titulo: `${esc(ator.name)}: ${esc(NOME(def, item))}`,
      texto: esc(def.feito),
      nota: custo && `${custo}${def.sustentada ? ". Sustentada: 1 PM no início de cada turno" : ""}.`
    }),
    flags: def.sustentada
      ? { tormenta20: { itemData: { name: def.nome, duracao: { units: "sust", value: 0 } } } }
      : {}
  });
}

export async function desligarUso(item, key) {
  const achado = registroAtivo(item, key);
  const efeito = achado && usoLigado(item, achado.reg.id);
  if (efeito) await efeito.delete();
  return true;
}

export function alternarUso(item, key) {
  const achado = registroAtivo(item, key);
  return achado && usoLigado(item, achado.reg.id) ? desligarUso(item, key) : ligarUso(item, key);
}

/* ------------------------------------------------------------------ */
/* Animado: o escudo sai da mão e continua defendendo                 */
/* ------------------------------------------------------------------ */

/**
 * O sistema soma a Defesa de qualquer escudo que ocupe uma casa. Flutuando,
 * ele vai para uma casa de vestir além do limite: defende, não ocupa a mão
 * e não toma o lugar de um item vestido.
 */
async function soltarEscudo(item) {
  const casa = Number(item.system.equipado2?.slot) || 0;
  if (!usaCasas() || !casa) return {};
  const limite = Number(item.actor.system.equipamentos?.limiteVestido) || 4;
  await item.update({ "system.equipado2.slot": limite + 1.2, "system.equipado": true });
  return { casaAnterior: casa };
}

async function devolverEscudo(ator, item, casa) {
  if (!item || !casa || !item.system.equipado2?.slot) return;
  const outros = ator.items.filter(i => i.id !== item.id && Number(i.system.equipado2?.slot) > 0);
  if (podeReequipar(item, casa, outros)) {
    await item.update({ "system.equipado2.slot": casa, "system.equipado": true });
    return;
  }
  await item.update({ "system.equipado2.slot": 0, "system.equipado": false });
  ui.notifications.info(`${item.name}: a mão está ocupada, então o escudo ficou desequipado.`);
}

/* ------------------------------------------------------------------ */
/* Fim do uso                                                         */
/* ------------------------------------------------------------------ */

/** Sustentação controlada por outro módulo para este cartão, ou undefined. */
function sustentoDeFora(ator, mensagemId) {
  if (!mensagemId) return undefined;
  return ator.effects.find(e => e.statuses?.has?.("sustentando")
    && Object.values(e.flags ?? {}).some(f => f?.sustento?.mensagem === mensagemId));
}

const COBERTURA = "t20-hayd-gmtools";

/** deleteActiveEffect: arruma o que o encanto tinha mudado. */
export async function aoApagarEfeito(efeito, userId) {
  if (game.user.id !== userId) return;
  const ator = efeito.parent;
  if (ator?.documentName !== "Actor") return;

  // A sustentação caiu (sem PM, inconsciente, cancelada): o encanto cai junto.
  if (efeito.statuses?.has?.("sustentando")) {
    const mensagens = Object.values(efeito.flags ?? {}).map(f => f?.sustento?.mensagem).filter(Boolean);
    const ids = ator.effects.filter(e => mensagens.includes(e.flags?.[MODULO]?.sustento)).map(e => e.id);
    if (ids.length) await ator.deleteEmbeddedDocuments("ActiveEffect", ids);
    return;
  }

  const m = efeito.flags?.[MODULO];
  if (m?.sustento) {
    const fora = sustentoDeFora(ator, m.sustento);
    if (fora) await fora.delete();
  }
  if (m?.camuflagemPosta) await tirarCamuflagem(ator);
  if (!m?.usoDeEncanto) return;
  await null; // o item apagado leva os dois de uma vez: espera a leva terminar
  const juntos = ator.effects.filter(e => e.flags?.[MODULO]?.acompanha && e.flags[MODULO].entradaId === m.entradaId).map(e => e.id);
  if (juntos.length) await ator.deleteEmbeddedDocuments("ActiveEffect", juntos);
  if (m.casaAnterior) await devolverEscudo(ator, ator.items.get(m.itemId), m.casaAnterior);
  const def = USOS[m.key];
  if (def?.aoAcabar && ator.items.get(m.itemId)) {
    await ChatMessage.create({
      speaker: ChatMessage.getSpeaker({ actor: ator }),
      whisper: ator.hasPlayerOwner ? [] : game.users.filter(u => u.isGM).map(u => u.id),
      content: cartaoHTML({ icone: def.icone, titulo: `${esc(ator.name)}: fim de ${esc(def.nome)}`, texto: esc(def.aoAcabar) })
    });
  }
}

/** Camuflagem leve no token, lida pelo T20 Hayd GMTools. */
export async function porCamuflagem(ator) {
  if (!game.modules.get(COBERTURA)?.active) return false;
  let pos = false;
  for (const token of ator.getActiveTokens(false, true)) {
    if (token.getFlag(COBERTURA, "camuflagem")) continue; // já tem leve ou total
    await token.setFlag(COBERTURA, "camuflagem", "leve");
    pos = true;
  }
  return pos;
}

async function tirarCamuflagem(ator) {
  if (!game.modules.get(COBERTURA)?.active) return;
  for (const token of ator.getActiveTokens(false, true)) {
    if (token.getFlag(COBERTURA, "camuflagem") === "leve") await token.unsetFlag(COBERTURA, "camuflagem");
  }
}

/** Efeitos dos encantos que valem até o começo do turno de alguém. */
function efeitosAteOTurno(combate, filtro) {
  const atores = new Set(combate.combatants.map(c => c.actor).filter(Boolean));
  return [...atores].map(ator => ({
    ator,
    ids: ator.effects.filter(e => e.flags?.[MODULO]?.ateOTurnoDe && filtro(e.flags[MODULO])).map(e => e.id)
  })).filter(x => x.ids.length);
}

/** Modelos aplicados pelo cartão que duram rodadas ("cena" não entra). */
async function apagarModelos(combate, filtro = () => true) {
  const emRodadas = e => (ehV14() ? e.duration.expiry === "turnStart" : !!e.duration.rounds);
  for (const ator of new Set(combate.combatants.map(c => c.actor).filter(Boolean))) {
    const ids = ator.effects.filter(e => e.flags?.[MODULO]?.copiaDeModelo && emRodadas(e) && filtro(e)).map(e => e.id);
    if (ids.length) await ator.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
}

/** updateCombat: no começo do turno, vence o que dura 1 rodada e pergunta do que é sustentado. */
export async function aoAvancarTurno(combate, mudou) {
  if (!("turn" in mudou || "round" in mudou) || game.user !== game.users.activeGM || !(combate.round > 0)) return;
  // v13: o prazo só conta, não acaba (o ácido da Corrosiva queimaria todo turno).
  if (!ehV14()) await apagarModelos(combate, e => e.duration.remaining <= 0);
  const ator = combate.combatant?.actor;
  if (!ator) return;

  const agora = chaveDaRodada(combate);
  // Ligado antes do combate, o da primeira rodada espera por ela.
  const venceu = m => (m.primeiraRodada
    ? (m.desde ? m.desde !== agora : combate.round > 1)
    : m.ateOTurnoDe === ator.uuid && m.desde !== agora);
  for (const { ator: dono, ids } of efeitosAteOTurno(combate, venceu)) {
    await dono.deleteEmbeddedDocuments("ActiveEffect", ids);
  }
  for (const efeito of ator.effects.filter(e => e.flags?.[MODULO]?.usoDeEncanto)) {
    const { key, sustento } = efeito.flags[MODULO];
    if (USOS[key]?.sustentada && !sustentoDeFora(ator, sustento)) await pedirSustentacao(ator, efeito);
    if (USOS[key]?.noTurno) await avisarLabaredas(ator, efeito);
  }
}

/** deleteCombat: ninguém mais vira o turno, então o que dura 1 rodada acaba. */
export async function aoEncerrarCombate(combate) {
  if (game.user !== game.users.activeGM) return;
  for (const { ator, ids } of efeitosAteOTurno(combate, () => true)) await ator.deleteEmbeddedDocuments("ActiveEffect", ids);
  await apagarModelos(combate);
}

function pedirSustentacao(ator, efeito) {
  const { key, itemId, entradaId } = efeito.flags[MODULO];
  const def = USOS[key];
  const dados = `data-ator="${esc(ator.uuid)}" data-item="${itemId}" data-entrada="${entradaId}" data-chave="${key}"`;
  return ChatMessage.create({
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    whisper: ator.hasPlayerOwner ? [] : game.users.filter(u => u.isGM).map(u => u.id),
    content: cartaoHTML({
      icone: "fa-solid fa-hourglass-half",
      titulo: `${esc(ator.name)}: manter ${esc(def.nome)} (${esc(def.ativo)})?`,
      corpo: `<div class="hayd-itens-acoes">
          <button type="button" data-hayd-acao="encanto-sustentar" ${dados}><i class="fa-solid fa-check"></i> Manter (1 PM)</button>
          <button type="button" data-hayd-acao="encanto-soltar" ${dados}><i class="fa-solid fa-ban"></i> Encerrar</button>
        </div>`,
      nota: "Se ninguém clicar, continua valendo."
    })
  });
}

/** Botões do cartão de sustentação. */
export async function responderSustentacao(acao, ator, { item: itemId, entrada, chave }) {
  const item = ator.items.get(itemId);
  if (!item || !usoLigado(item, entrada)) {
    ui.notifications.info("Este encanto já foi encerrado.");
    return true;
  }
  if (acao === "encanto-soltar") return desligarUso(item, chave);
  if (limiteGasto(item, entrada, "rodada")) {
    ui.notifications.info("Já foi mantido nesta rodada.");
    return true;
  }
  if (!(await gastarPM(ator, 1))) return false;
  await marcarLimite(item, entrada, "rodada");
  return true;
}

/* ------------------------------------------------------------------ */
/* Botão direito e aba                                                */
/* ------------------------------------------------------------------ */

const maiuscula = t => t.charAt(0).toUpperCase() + t.slice(1);

/** Situação de cada encanto de ligar do item, para o menu e para a aba. */
export function usosDoItem(item) {
  return Object.entries(USOS).flatMap(([key, def]) => {
    const achado = item?.actor && item.flags?.[MODULO] && especialLigado(key) ? registroAtivo(item, key) : null;
    if (!achado) return [];
    const ligado = !!usoLigado(item, achado.reg.id);
    return [{
      key, id: achado.reg.id, icone: def.icone, ligado, emUso: itemEmUso(item),
      rotulo: ligado ? maiuscula(def.desligar) : `${maiuscula(def.ligar)}${def.custo ? ` (${def.custo} PM)` : ""}`,
      estado: ligado ? maiuscula(def.ativo) : (itemEmUso(item) ? "Desligado" : "Equipe o item para usar"),
      gasto: !!def.umaPorCena && !ligado && limiteGasto(item, achado.reg.id, "cena")
    }];
  });
}

export function opcoesMenuEncantos(item, menuItems) {
  if (!item?.isOwner || !itemEmUso(item)) return;
  for (const u of usosDoItem(item)) {
    menuItems.push(itemDeMenu({
      name: `${USOS[u.key].nome}: ${u.rotulo.charAt(0).toLowerCase()}${u.rotulo.slice(1)}`,
      icon: `<i class="${u.icone}"></i>`,
      callback: () => alternarUso(item, u.key)
    }));
  }
}

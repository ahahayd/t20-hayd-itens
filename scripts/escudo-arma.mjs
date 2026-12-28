/**
 * t20-hayd-itens | escudo-arma.mjs
 * Ataque com o escudo: todo escudo numa ficha de personagem ganha uma arma
 * vinculada ("Escudo leve (Arma)"), que nasce, muda de nome, equipa e some
 * junto com ele. Os aprimoramentos de ataque do escudo (Espinhoso,
 * Esmagador, Balístico, homebrews) são copiados para a arma e valem ao
 * atacar com ela. A arma não pesa nem ocupa espaço: o peso é do escudo.
 *
 * Flags:
 *   arma   `armaDoEscudo`      id do escudo
 *   escudo `semAtaqueDoEscudo` o jogador apagou a arma; não recriar sozinho
 *   efeito `copiaDoEscudo`     id do escudo de onde o efeito foi copiado
 */

import { MODULO } from "./catalogo.mjs";
import { ehV14 } from "./versao.mjs";
import { FLAG_NAO_IDENTIFICADO } from "./identificacao.mjs";
import { cargaDoEscudo } from "./balistico.mjs";
import {
  ehEscudo, escudoPesado, nomeDaArma, pareceArmaDeEscudo,
  efeitoDoAtaqueDoEscudo, efeitoTemCusto, comForcaNoDano,
  estadoEquipado, mesmoEstado
} from "./escudo-arma-regras.mjs";

const FLAG_ARMA = "armaDoEscudo";
const FLAG_SEM_ATAQUE = "semAtaqueDoEscudo";
const FLAG_COPIA = "copiaDoEscudo";
const CONFIG_ATIVA = "ataqueDoEscudo";
const OPCAO = "haydEscudo"; // marca as mudanças feitas por aqui (evita laço)

const PACOTE = "tormenta20.equipamentos";
const MODELOS = { leve: "Escudo leve (Arma)", pesado: "Escudo pesado (Arma)" };
const DESCRICAO = "<p>Você pode usar um escudo como uma arma marcial, mas perde seu bônus na Defesa até o próximo turno.</p>";

export function registrarConfiguracao() {
  game.settings.register(MODULO, CONFIG_ATIVA, {
    name: "Ataque com o escudo",
    hint: "Escudos nas fichas de personagem ganham uma arma vinculada para atacar com eles. Ela equipa, muda de nome e some junto com o escudo, e usa os aprimoramentos de ataque dele (Espinhoso, Esmagador…).",
    scope: "world", config: true, type: Boolean, default: true
  });
}

function ativo() {
  try { return game.settings.get(MODULO, CONFIG_ATIVA); }
  catch (_e) { return false; }
}

const fichaDePersonagem = ator => ator?.type === "character";

export function armaDoEscudo(escudo) {
  return escudo?.actor?.items.find(i => i.type === "arma" && i.flags?.[MODULO]?.[FLAG_ARMA] === escudo.id) ?? null;
}

export function escudoDaArma(arma) {
  const id = arma?.flags?.[MODULO]?.[FLAG_ARMA];
  return id ? arma.actor?.items.get(id) ?? null : null;
}

/* ------------------------------------------------------------------ */
/* Criação                                                            */
/* ------------------------------------------------------------------ */

/** Dados da arma: o modelo do compêndio do sistema, ajustado ao escudo. */
async function dadosDaArma(escudo) {
  const nomeModelo = escudoPesado(escudo) ? MODELOS.pesado : MODELOS.leve;
  let dados = null;
  try {
    const pacote = game.packs.get(PACOTE);
    const indice = await pacote?.getIndex();
    const entrada = indice?.find(e => e.name === nomeModelo);
    if (entrada) dados = (await pacote.getDocument(entrada._id))?.toObject();
  } catch (err) {
    console.warn(`${MODULO} | Modelo "${nomeModelo}" não encontrado no compêndio`, err);
  }
  dados ??= modeloManual(escudoPesado(escudo));
  delete dados._id;
  delete dados.folder;
  delete dados.sort;
  delete dados._stats;
  delete dados.ownership;

  const sis = dados.system ??= {};
  const estado = estadoEquipado(escudo.system);
  dados.name = nomeDaArma(escudo.name);
  dados.img = escudo.img || dados.img;
  sis.peso = 0;
  sis.espacos = 0;
  sis.preco = 0;
  sis.qtd = 1;
  sis.equipado = estado.equipado ? 1 : 0;
  sis.equipado2 = { ...(sis.equipado2 ?? {}), type: "hand", slot: estado.slot };
  if (Array.isArray(sis.rolls)) sis.rolls = comForcaNoDano(sis.rolls);
  dados.effects = [];
  dados.flags = { [MODULO]: { [FLAG_ARMA]: escudo.id } };
  return dados;
}

/** Sem o compêndio: a arma montada à mão (Tormenta20, p. 152). */
function modeloManual(pesado) {
  return {
    name: pesado ? MODELOS.pesado : MODELOS.leve,
    type: "arma",
    system: {
      description: { value: DESCRICAO },
      rolls: [
        { name: "Ataque", key: "ataque0", type: "ataque", parts: [["1d20", "", ""], ["luta", "", ""]], versatil: "" },
        { name: "Dano", key: "dano1", type: "dano", parts: [[pesado ? "1d6" : "1d4", "impacto", ""], ["@for", "", ""]], versatil: "" }
      ],
      criticoM: 20, criticoX: 2,
      proficiencia: "marcial", proposito: "corpo-a-corpo",
      empunhadura: pesado ? "uma" : "leve",
      propriedades: { leve: !pesado }
    }
  };
}

/** Cria (ou adota uma solta do compêndio) a arma do escudo. */
export async function criarArma(escudo) {
  const ator = escudo?.actor;
  if (!ator || !ehEscudo(escudo) || armaDoEscudo(escudo)) return null;

  const solta = ator.items.find(i => i.type === "arma" && !i.flags?.[MODULO]?.[FLAG_ARMA]
    && pareceArmaDeEscudo(i.name, escudo.name));
  let arma;
  if (solta) {
    await solta.update({
      name: nomeDaArma(escudo.name),
      [`flags.${MODULO}.${FLAG_ARMA}`]: escudo.id
    }, { [OPCAO]: true });
    arma = solta;
  } else {
    [arma] = await ator.createEmbeddedDocuments("Item", [await dadosDaArma(escudo)], { [OPCAO]: true });
  }
  if (escudo.getFlag(MODULO, FLAG_SEM_ATAQUE)) await escudo.unsetFlag(MODULO, FLAG_SEM_ATAQUE);
  if (arma) await sincronizarEfeitos(escudo);
  return arma;
}

/* ------------------------------------------------------------------ */
/* Efeitos de ataque do escudo                                        */
/* ------------------------------------------------------------------ */

/** Copia para a arma os efeitos do escudo que valem no ataque com ele. Um pedido por vez em cada escudo. */
const emCurso = new Map();
export function sincronizarEfeitos(escudo) {
  if (!escudo) return Promise.resolve();
  const vez = (emCurso.get(escudo.uuid) ?? Promise.resolve()).catch(() => {}).then(() => copiarEfeitos(escudo, armaDoEscudo(escudo)));
  emCurso.set(escudo.uuid, vez);
  return vez;
}

async function copiarEfeitos(escudo, arma) {
  if (!arma) return;
  const oculto = !!escudo.flags?.[MODULO]?.[FLAG_NAO_IDENTIFICADO];
  const v14 = ehV14();
  const semBalas = cargaDoEscudo(escudo)?.balas === 0;

  const novos = [];
  for (const efeito of escudo.effects) {
    if (!efeitoDoAtaqueDoEscudo(efeito, MODULO)) continue;
    const bala = efeito.flags?.[MODULO]?.key === "balistico";
    if (bala && semBalas) continue;
    const dados = efeito.toObject();
    delete dados._id;
    dados.origin = arma.uuid;
    const hayd = { ...(dados.flags?.[MODULO] ?? {}) };
    delete hayd.entradaId; // a arma não tem a entrada; a reconstrução não mexe na cópia
    dados.flags = { ...dados.flags, [MODULO]: { ...hayd, [FLAG_COPIA]: escudo.id } };
    /* "Use ao atacar com o escudo": no escudo vem desmarcado; na arma do
     * escudo sempre vale. O que custa PM continua como está, e a bala é
     * sempre escolha de quem ataca. */
    if (bala || (dados.disabled && !efeitoTemCusto(dados))) {
      dados.disabled = bala && !v14;
      if (v14 && dados.system?.abilityUse) dados.system.abilityUse.automatic = !bala;
    }
    if (oculto) {
      dados.name = "Efeito do escudo";
      dados.description = "<p>Efeito de um escudo não identificado.</p>";
    }
    novos.push(dados);
  }

  const velhos = arma.effects.filter(e => e.flags?.[MODULO]?.[FLAG_COPIA]).map(e => e.id);
  if (velhos.length) await arma.deleteEmbeddedDocuments("ActiveEffect", velhos, { render: false, [OPCAO]: true });
  if (novos.length) await arma.createEmbeddedDocuments("ActiveEffect", novos, { render: false, [OPCAO]: true });
}

/* Várias mudanças seguidas no escudo (adicionar um encanto cria e apaga
 * efeitos) viram uma sincronização só. */
const pendentes = new Map();
function agendarSincronizacao(escudo) {
  clearTimeout(pendentes.get(escudo.uuid));
  pendentes.set(escudo.uuid, setTimeout(() => {
    pendentes.delete(escudo.uuid);
    sincronizarEfeitos(escudo).catch(err =>
      console.error(`${MODULO} | Falha ao copiar os efeitos do escudo para a arma`, err));
  }, 150));
}

/* ------------------------------------------------------------------ */
/* Ganchos                                                            */
/* ------------------------------------------------------------------ */

export function aoCriarItem(item, options, userId) {
  if (game.user.id !== userId || options?.[OPCAO] || !ativo()) return;
  const ator = item.actor;
  if (!ator) return;

  // Arma de escudo trazida de outra ficha: sem o escudo, vira arma comum.
  if (item.type === "arma" && item.flags?.[MODULO]?.[FLAG_ARMA] && !escudoDaArma(item)) {
    item.unsetFlag(MODULO, FLAG_ARMA).catch(() => {});
    return;
  }
  if (!ehEscudo(item) || !fichaDePersonagem(ator)) return;
  criarArma(item).catch(err => console.error(`${MODULO} | Falha ao criar a arma do escudo`, err));
}

export function aoAtualizarItem(item, mudou, options, userId) {
  if (game.user.id !== userId || options?.[OPCAO] || !item.actor) return;

  if (ehEscudo(item)) {
    const arma = armaDoEscudo(item);
    if (!arma) return;
    const patch = {};
    if ("name" in mudou) patch.name = nomeDaArma(item.name);
    if ("img" in mudou) patch.img = item.img;
    const estado = estadoEquipado(item.system);
    if (!mesmoEstado(estado, estadoEquipado(arma.system))) {
      patch["system.equipado"] = estado.equipado ? 1 : 0;
      patch["system.equipado2.slot"] = estado.slot;
    }
    if (Object.keys(patch).length) arma.update(patch, { [OPCAO]: true }).catch(() => {});
    // Identificar / tornar não identificado muda o nome dos efeitos copiados.
    if (mudou.flags?.[MODULO] && Object.keys(mudou.flags[MODULO]).some(k => k.includes(FLAG_NAO_IDENTIFICADO))) {
      agendarSincronizacao(item);
    }
    return;
  }

  /* Arma do escudo desequipada pelo sistema (outro item tomou a mão):
   * o escudo vai junto, e vice-versa. */
  if (item.type === "arma" && item.flags?.[MODULO]?.[FLAG_ARMA]) {
    const escudo = escudoDaArma(item);
    if (!escudo) return;
    const estado = estadoEquipado(item.system);
    if (mesmoEstado(estado, estadoEquipado(escudo.system))) return;
    escudo.update({
      "system.equipado": estado.equipado,
      "system.equipado2.slot": estado.slot
    }, { [OPCAO]: true }).catch(() => {});
  }
}

export function aoApagarItem(item, options, userId) {
  if (game.user.id !== userId || options?.[OPCAO] || !item.actor) return;
  const ator = item.actor;

  if (ehEscudo(item)) {
    const armas = ator.items.filter(i => i.type === "arma" && i.flags?.[MODULO]?.[FLAG_ARMA] === item.id);
    if (armas.length) {
      ator.deleteEmbeddedDocuments("Item", armas.map(a => a.id), { [OPCAO]: true }).catch(() => {});
    }
    return;
  }

  // O jogador apagou só a arma: o escudo fica sem ataque até pedir de novo.
  if (item.type === "arma" && item.flags?.[MODULO]?.[FLAG_ARMA]) {
    const escudo = ator.items.get(item.flags[MODULO][FLAG_ARMA]);
    if (escudo) escudo.setFlag(MODULO, FLAG_SEM_ATAQUE, true).catch(() => {});
  }
}

/** Efeito criado, mudado ou apagado num escudo com arma: recopia. */
export function aoMudarEfeito(efeito, userId, options) {
  if (game.user.id !== userId || options?.[OPCAO]) return;
  const escudo = efeito?.parent;
  if (!(escudo instanceof Item) || !ehEscudo(escudo) || !escudo.actor) return;
  if (!armaDoEscudo(escudo)) return;
  agendarSincronizacao(escudo);
}

/** Menu de contexto do escudo: recriar o ataque que foi apagado. */
export function opcoesMenu(item, menuItems, itemDeMenu) {
  if (!ehEscudo(item) || !item.actor?.isOwner || armaDoEscudo(item)) return;
  menuItems.push(itemDeMenu({
    name: "Criar ataque com o escudo",
    icon: '<i class="fa-solid fa-shield-halved"></i>',
    callback: () => criarArma(item).catch(err =>
      console.error(`${MODULO} | Falha ao criar a arma do escudo`, err))
  }));
}

/** Mundo aberto (Mestre): escudos que já estavam nas fichas ganham a arma. */
export async function criarArmasQueFaltam() {
  if (!ativo() || game.user !== game.users.activeGM) return;
  for (const ator of game.actors) {
    if (!fichaDePersonagem(ator)) continue;
    for (const escudo of ator.items) {
      if (!ehEscudo(escudo) || escudo.getFlag(MODULO, FLAG_SEM_ATAQUE) || armaDoEscudo(escudo)) continue;
      try { await criarArma(escudo); }
      catch (err) { console.error(`${MODULO} | Falha ao criar a arma de ${escudo.uuid}`, err); }
    }
  }
}

/** Aba "Melhorias & Encantos" da arma do escudo: aponta para o escudo. */
export function avisoDaAba(item) {
  const escudo = escudoDaArma(item);
  if (!escudo) return null;
  const nome = foundry.utils.escapeHTML(escudo.name);
  return `<p class="t20i-aviso-escudo"><i class="fa-solid fa-shield-halved"></i>
    Este é o ataque com o escudo <strong>${nome}</strong>. Melhorias, encantos e
    material ficam no escudo; os que valem no ataque (Espinhoso, Esmagador…)
    são aplicados aqui sozinhos.</p>`;
}

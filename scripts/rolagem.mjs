/**
 * t20-hayd-itens | rolagem.mjs
 * Ganchos no fluxo de uso de itens do sistema (ItemT20.rollDamage e
 * ItemT20.displayCard), para o que os Efeitos Ativos não expressam:
 *
 *  - dano fixo tipado ("2[fogo]"): o sistema só tipa dados; aqui a parte
 *    vira [2, "fogo"] antes da rolagem;
 *  - Pena de Kraken: no crítico, o dado da arma sobe dois passos;
 *  - Assassina: dados do Ataque Furtivo viram d8 e, com os 2 PM, rolam
 *    novamente os 1s;
 *  - rolagens extras de efeitos usados (raio da Elétrica, bola de fogo da
 *    Flamejante, PV temporários do Drenante…), no mesmo cartão;
 *  - cópias dos modelos oferecidas no chat saem limpas (o sistema mistura
 *    nelas as mudanças de todos os efeitos do ataque);
 *  - efeitos que agem ao serem usados (RD da Cuidadora aplicada no
 *    usuário, ativação da Dançarina).
 */

import { MODULO } from "./catalogo.mjs";
import { registroAtivo, opcoesDoRegistro } from "./efeitos.mjs";
import {
  separarNumeroTipado, subirPassos, dadosAssassina, acharSugestao,
  aplicacoesDoFormulario, temFormulario, nomearDadoDaArma, mediaDosDados
} from "./regras.mjs";
import { ativarDancarina, especialLigado } from "./automacoes.mjs";
import { ehV14, usoDe, mudancasV14 } from "./versao.mjs";
import { aoUsarItem, usaMunicao, municaoDaArma } from "./municao.mjs";
import { impedirUso } from "./condicao.mjs";
import { EFEITO_OCULTO } from "./identificacao.mjs";
import { aposLancar, comCartao } from "./encantos-chat.mjs";
import { mirarParaPeca } from "./encantos-acao.mjs";
import { marcarLinhasUsadas } from "./encantos-janela.mjs";
import { gastarBala } from "./balistico.mjs";

const TIPOS_USO = {
  atributo: "ability", pericia: "skill", arma: "attack", magia: "spell",
  poder: "power", consumivel: "consumable", equipamento: "equipment"
};

/* ------------------------------------------------------------------ */
/* Registro                                                           */
/* ------------------------------------------------------------------ */

export function registrarEnvoltorios() {
  envolver("rollDamage", aoRolarDano);
  envolver("rollFormula", function (original, ...args) {
    usarMedia(this, args[0]?.options ?? {});
    return original(...args);
  });
  envolver("displayCard", aoExibirCartao);
  envolver("prepareFinalAttributes", function (original, ...args) {
    const resultado = original(...args);
    if (this.type === "arma" && this.actor) nomearDadoDaArma(this.system?.rolls, this.name);
    return resultado;
  });
  // MIXED: sem munição ou com o item destruído, o uso nem chega a acontecer.
  envolver("roll", async function (original, ...args) {
    if (impedirUso(this)) return null;
    const mensagem = await aoUsarItem.call(this, original, ...args);
    try { await aposLancar(this, mensagem); }
    catch (err) { console.error(`${MODULO} | Falha nos encantos depois da magia`, err); }
    return mensagem;
  }, "MIXED");
}

/*
 * Barrar o uso (item destruído, sem munição...) é não chamar o resto da cadeia, e
 * o libWrapper avisa disso ao Mestre como conflito entre módulos. Entre os
 * módulos da família é o comportamento normal.
 */
const daFamilia = id => /^(t20-)?hayd-/.test(id ?? "");
Hooks.on("libWrapper.ConflictDetected", (id, outro) => (daFamilia(id) && daFamilia(outro) ? false : undefined));

/** Envolve um método de ItemT20 (libWrapper, se ativo; senão, direto). */
function envolver(metodo, fn, tipo = "WRAPPER") {
  const classe = CONFIG.Item.documentClass;
  if (typeof classe?.prototype?.[metodo] !== "function") {
    console.warn(`${MODULO} | ItemT20.${metodo} não encontrado — automações de rolagem desligadas.`);
    return;
  }
  if (globalThis.libWrapper && game.modules.get("lib-wrapper")?.active) {
    libWrapper.register(MODULO, `CONFIG.Item.documentClass.prototype.${metodo}`,
      function (original, ...args) { return fn.call(this, original, ...args); }, tipo);
    return;
  }
  const original = classe.prototype[metodo];
  classe.prototype[metodo] = function (...args) {
    return fn.call(this, (...a) => original.apply(this, a), ...args);
  };
}

/* ------------------------------------------------------------------ */
/* Efeitos aplicados neste uso                                        */
/* ------------------------------------------------------------------ */

/**
 * Efeitos de uso aplicados no uso em curso: pelas marcações do diálogo
 * (aprs) ou, sem diálogo, todos os ativos que o sistema aplicou.
 * @returns {{efeito: ActiveEffect, qtd: number}[]}
 */
export function efeitosAplicados(item, opcoes = {}) {
  const ator = item.actor;
  if (!ator) return [];
  const saida = [];

  // v14: os efeitos de uso podem vir do próprio item, de outros itens do
  // ator ou do ator; o sistema deixa a lista pronta na cópia rolada.
  if (ehV14()) {
    const aplicaveis = item.applicableOnUseEffects ?? item._allApplicableOnUseEffects?.() ?? [];
    const porId = id => aplicaveis.find(e => e.id === id) ?? item.effects.get(id) ?? ator.effects.get(id);
    if (temFormulario(opcoes)) {
      for (const [id, qtd] of aplicacoesDoFormulario(opcoes)) {
        const efeito = porId(id);
        if (efeito) saida.push({ efeito, qtd });
      }
      return saida;
    }
    // Sem diálogo, o sistema aplica os efeitos de uso marcados como automáticos.
    if (!Array.isArray(opcoes.onUseEffects)) return saida;
    for (const efeito of aplicaveis) {
      if (usoDe(efeito).automatico) saida.push({ efeito, qtd: 1 });
    }
    return saida;
  }

  if (temFormulario(opcoes)) {
    for (const [id, qtd] of aplicacoesDoFormulario(opcoes)) {
      const efeito = item.effects.get(id) ?? ator.effects.get(id);
      if (efeito) saida.push({ efeito, qtd });
    }
    return saida;
  }

  // Sem diálogo, o sistema aplica todo efeito de uso não suspenso.
  if (!Array.isArray(opcoes.onUseEffects)) return saida;
  const tipo = TIPOS_USO[item.type];
  for (const efeito of item.effects) {
    const t = efeito.flags?.tormenta20 ?? {};
    if (t.onuse && !efeito.disabled && (t.self || t[tipo])) saida.push({ efeito, qtd: 1 });
  }
  for (const efeito of ator.effects) {
    const t = efeito.flags?.tormenta20 ?? {};
    if (t.onuse && !efeito.disabled && t[tipo]) saida.push({ efeito, qtd: 1 });
  }
  return saida;
}

/* ------------------------------------------------------------------ */
/* Modelos oferecidos no chat                                         */
/* ------------------------------------------------------------------ */

/**
 * Cópia de um modelo pronta para ir a um ator: mudanças, duração e estado
 * inicial do catálogo (o sistema forçaria "ativo", "cena" e as mudanças
 * de todos os efeitos usados no ataque).
 */
export function sanearCopiaDeModelo(dados) {
  const m = dados?.flags?.[MODULO];
  if (!m?.modelo) return dados;
  const saida = foundry.utils.deepClone(dados);
  const duracao = m.duracaoModelo;

  // `onuse` da cópia sai do catálogo, não do item: um modelo destravado
  // (naoSuspenso) fica marcado como de uso NO ITEM só para o sistema não o
  // listar sozinho — no alvo ele tem de voltar ao que o catálogo pediu.
  if (ehV14()) {
    // v14: system.changes, system.onuse e duração em value/units/expiry.
    saida.system ??= {};
    saida.system.changes = mudancasV14(m.changesModelo ?? []);
    delete saida.changes;
    saida.system.onuse = !!m.modeloUso;
    if (saida.system.onuse) {
      saida.system.abilityUse = { ...(saida.system.abilityUse ?? {}), automatic: !m.suspensoNoAlvo };
      saida.system.abilityUse.types = (saida.system.abilityUse.types ?? []).filter(t => t !== "self");
    }
    saida.duration = duracao === "cena"
      ? { value: null, units: "rounds", expiry: "sceneEnd" }
      : { value: Number(duracao?.rounds) || 1, units: "rounds", expiry: "turnStart" };
    delete saida.start;
    saida.flags.tormenta20 = {};
    // Efeito de uso no 1.6 fica sempre disabled (vale só quando usado).
    saida.disabled = saida.system.onuse || !!m.suspensoNoAlvo;
  } else {
    saida.changes = foundry.utils.deepClone(m.changesModelo ?? []);
    const t = { ...(saida.flags.tormenta20 ?? {}), self: false, onuse: !!m.modeloUso };
    if (duracao === "cena") {
      t.durationScene = true;
      saida.duration = {};
    } else {
      t.durationScene = false;
      saida.duration = { rounds: Number(duracao?.rounds) || 1 };
    }
    saida.flags.tormenta20 = t;
    saida.disabled = !!m.suspensoNoAlvo;
  }
  saida.transfer = false;
  saida.flags[MODULO] = {
    copiaDeModelo: m.modelo,
    ...(m.expiraAoSofrerDano ? { expiraAoSofrerDano: true } : {})
  };
  delete saida._id;
  return saida;
}

function sanearEfeitosDoCartao(opcoes) {
  for (const grupo of opcoes.effects ?? []) {
    if (!Array.isArray(grupo)) continue;
    for (let i = 0; i < grupo.length; i++) {
      const bruto = grupo[i]?.toObject ? grupo[i].toObject() : grupo[i];
      if (bruto?.flags?.[MODULO]?.modelo) grupo[i] = sanearCopiaDeModelo(bruto);
    }
  }
}

/** Aplica um modelo do item direto no ator (ex.: RD da Cuidadora). */
export async function aplicarModeloNoUsuario(item, ator, modeloId) {
  const modelo = item.effects.find(e => e.flags?.[MODULO]?.modelo === modeloId);
  if (!modelo) return;
  const dados = sanearCopiaDeModelo(modelo.toObject());
  dados.origin = item.uuid;
  await ator.createEmbeddedDocuments("ActiveEffect", [dados]);
  ui.notifications.info(`${dados.name}: aplicado em ${ator.name}.`);
}

/* ------------------------------------------------------------------ */
/* rollDamage                                                         */
/* ------------------------------------------------------------------ */

function ataqueCritico(item) {
  return Object.values(item.system?.rolled ?? {}).some(r => r?._critical);
}

/** Pena de Kraken (variante de arma) valendo nesta arma? */
function krakenAtivo(item) {
  if (!especialLigado("pena-de-kraken", "kraken")) return false;
  const achado = registroAtivo(item, "pena-de-kraken");
  return !!achado && opcoesDoRegistro(item, achado.lista, achado.reg).variante === "arma";
}

/** Poder de Ataque Furtivo escolhido na Assassina (ou achado pelo nome). */
function poderFurtivo(ator, alvos) {
  const poderes = ator.items.filter(i => i.type === "poder");
  const escolhido = poderes.find(p => alvos?.includes(p.name));
  if (escolhido) return escolhido;
  const nome = acharSugestao(poderes.map(p => p.name), "Ataque Furtivo");
  return nome ? poderes.find(p => p.name === nome) : null;
}

function prepararDano(item, opcoes) {
  const rolls = (item.system?.rolls ?? []).filter(r => r.type === "dano" && Array.isArray(r.parts));

  // "2[fogo]": o sistema montaria "2[fogo][corte]" e a rolagem quebraria.
  for (const r of rolls) {
    for (let i = 0; i < r.parts.length; i++) {
      const p = r.parts[i];
      const tipado = Array.isArray(p) ? separarNumeroTipado(p[0]) : null;
      if (tipado) r.parts[i] = [tipado.valor, tipado.tipo, p[2] ?? ""];
    }
  }

  if (item.type !== "arma" || !item.actor) return;
  // Os encantos especiais da munição carregada valem neste ataque; com a
  // mesma entrada nos dois, vale a da arma.
  const municao = usaMunicao(item) ? municaoDaArma(item) : null;
  if (!item.flags?.[MODULO] && !municao?.flags?.[MODULO]) return;
  const naArmaOuMunicao = key => registroAtivo(item, key) ?? (municao && registroAtivo(municao, key));

  // v13: o sistema acha o Lancinante pela marca em system.upgrades da arma;
  // o da munição marca só a cópia rolada. (v14: a cópia do efeito basta.)
  const upgrades = item.system?.upgrades;
  if (!ehV14() && municao && upgrades && registroAtivo(municao, "lancinante")
    && !Object.values(upgrades).includes("lancinating")) {
    upgrades[Object.entries(upgrades).find(([, v]) => !v)?.[0] ?? "material"] = "lancinating";
  }

  // Pena de Kraken: crítico sobe o dado da arma em dois passos, antes de
  // o sistema multiplicar (o multiplicador age sobre o primeiro dado).
  if (ataqueCritico(item) && (krakenAtivo(item) || (municao && krakenAtivo(municao)))) {
    const tabela = CONFIG.T20?.passosDano;
    for (const r of rolls) {
      const base = r.parts[0];
      if (Array.isArray(base) && typeof base[0] === "string") r.parts[0] = [subirPassos(base[0], 2, tabela), ...base.slice(1)];
    }
  }

  // Assassina: o furtivo entra no dano como a rolagem do próprio poder
  // (mudança "dano: roll"); a parte é identificada por essa referência.
  const assassina = especialLigado("assassina") ? naArmaOuMunicao("assassina") : null;
  if (assassina) {
    const poder = poderFurtivo(item.actor, assassina.reg.alvos);
    const ref = poder?.system?.rolls?.find(r => r.type === "dano")?.parts?.[0];
    const aplicados = efeitosAplicados(item, opcoes);
    const usouFurtivo = poder && aplicados.some(({ efeito }) => (efeito.origin ?? "").endsWith(`Item.${poder.id}`));
    if (ref && usouFurtivo) {
      const rerrolar = aplicados.some(({ efeito }) => efeito.flags?.[MODULO]?.gatilho === "assassina");
      for (const r of rolls) {
        for (let i = 1; i < r.parts.length; i++) {
          const p = r.parts[i];
          if (p === ref || (Array.isArray(p) && p[0] === ref[0] && p[1] === ref[1])) {
            r.parts[i] = [dadosAssassina(p[0], rerrolar), p[1], p[2] ?? ""];
          }
        }
      }
    }
  }
}

/** Rolagens à parte de efeitos usados, no mesmo cartão (após o dano). */
async function rolagensExtras(item, opcoes) {
  if (!item.actor || !item.system?.rolled) return;
  const critico = ataqueCritico(item);
  for (const { efeito } of efeitosAplicados(item, opcoes)) {
    const extra = efeito.flags?.[MODULO]?.rolagemExtra;
    if (!extra?.formula || (extra.soCritico && !critico)) continue;
    // Item não identificado: o título não pode entregar o encanto.
    const oculto = efeito.name === EFEITO_OCULTO;
    let titulo = (!oculto && extra.titulo) || efeito.name;
    for (let n = 2; oculto && item.system.rolled[titulo]; n++) titulo = `${efeito.name} (${n})`;
    const roll = await new Roll(extra.formula, item.getRollData(), {
      type: "damage", haydExtra: true, ...(extra.receber ? { haydReceber: true } : {})
    }).evaluate();
    item.system.rolled[titulo] = roll;
  }
}

/** Khalmyrita marcado na janela: a magia sai com a média, sem rolar. */
function usarMedia(item, opcoes) {
  if (item.type !== "magia" || !efeitosAplicados(item, opcoes).some(({ efeito }) => efeito.flags?.[MODULO]?.key === "khalmyrita")) return;
  for (const r of item.system.rolls ?? []) {
    if (!Array.isArray(r.parts)) continue;
    const medias = mediaDosDados(r.parts.map(p => p[0]));
    r.parts = r.parts.map((p, i) => [medias[i], ...p.slice(1)]);
  }
}

async function aoRolarDano(original, ...args) {
  const opcoes = args[0]?.options ?? {};
  try { prepararDano(this, opcoes); usarMedia(this, opcoes); }
  catch (err) { console.error(`${MODULO} | Falha ao preparar o dano`, err); }

  const resultado = await original(...args);

  try { await rolagensExtras(this, opcoes); }
  catch (err) { console.error(`${MODULO} | Falha nas rolagens extras`, err); }
  return resultado;
}

/* ------------------------------------------------------------------ */
/* displayCard                                                        */
/* ------------------------------------------------------------------ */

/**
 * Efeitos que agem ao serem usados. O sistema rola uma CÓPIA do item
 * (sem id); o item de verdade vem de options.itemId.
 */
async function efeitosPosUso(item, opcoes) {
  const ator = item.actor;
  const real = ator?.items.get(opcoes.itemId ?? item.id);
  if (!real) return;
  for (const { efeito } of efeitosAplicados(item, opcoes)) {
    const m = efeito.flags?.[MODULO];
    if (!m) continue;
    if (m.aplicaNoUsuario) await aplicarModeloNoUsuario(real, ator, m.aplicaNoUsuario);
    if (m.gatilho === "dancarina" && especialLigado("dancarina") && registroAtivo(real, "dancarina")) {
      await ativarDancarina(real, m.entradaId, { pagar: false });
    }
  }
}

/**
 * v14: o bônus passivo da arma ou do equipamento já vale em quem o usa
 * (`transfer`), mas o sistema também o oferece no cartão, como se fosse para
 * aplicar em alguém. Condição citada pela arma não tem essa marca e continua.
 */
export function semPassivosNoCartao(grupos, tipo) {
  if (!["arma", "equipamento"].includes(tipo)) return grupos;
  return grupos.filter(g => {
    const ef = Array.isArray(g) ? g[0] : g;
    if (ef?.flags?.[MODULO]?.key === "lancinante") return false; // só marca a arma para o crítico
    return !(ef?.transfer === true && !ef.system?.onuse);
  });
}

/**
 * v13: o sistema só acha pelo nome o modelo suspenso; o destravado
 * (`naoSuspenso`, o +2 na Defesa da Cuidadora) ficava fora do cartão.
 */
function incluirModelosDestravados(item, real, opcoes) {
  for (const { efeito } of efeitosAplicados(item, opcoes)) {
    for (const c of efeito.changes) {
      if (c.key !== "efeito" || opcoes.effects.some(g => g[0]?.name === c.value)) continue;
      const modelo = real.effects.find(e => e.name === c.value && e.flags?.[MODULO]?.modelo);
      if (modelo) opcoes.effects.push([{ ...modelo.toObject(), origin: item.actor.uuid }]);
    }
  }
}

async function aoExibirCartao(original, ...args) {
  const opcoes = args[0]?.options ?? {};
  // Só no uso de verdade (o "mostrar cartão" do menu não passa pelo
  // motor de efeitos e não traz onUseEffects).
  const uso = Array.isArray(opcoes.onUseEffects);
  const real = this.actor?.items.get(opcoes.itemId ?? this.id) ?? this;
  try {
    if (Array.isArray(opcoes.effects)) {
      if (ehV14()) opcoes.effects = semPassivosNoCartao(opcoes.effects, this.type);
      else if (uso && this.actor) incluirModelosDestravados(this, real, opcoes);
    }
    sanearEfeitosDoCartao(opcoes);
  }
  catch (err) { console.error(`${MODULO} | Falha ao preparar os efeitos do cartão`, err); }

  const aplicados = uso ? efeitosAplicados(this, opcoes) : [];
  if (uso) mirarParaPeca(real, aplicados.map(({ efeito }) => efeito.flags?.[MODULO]?.key));
  const resultado = uso
    ? await comCartao({ real, sistema: this.system, tipo: this.type, aplicados }, () => original(...args))
    : await original(...args);

  if (uso && this.actor) {
    try {
      if (this.flags?.[MODULO]) await efeitosPosUso(this, opcoes);
      await marcarLinhasUsadas(this.actor, aplicados);
      await gastarBala(this, aplicados);
    } catch (err) { console.error(`${MODULO} | Falha nas automações de uso`, err); }
  }
  return resultado;
}

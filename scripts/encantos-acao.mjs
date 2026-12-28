/**
 * t20-hayd-itens | encantos-acao.mjs
 * Encantos que o jogador ativa:
 *  - pelo botão direito, na hora e sem janela (Assustador, Gélido, Abissal…),
 *    com a CD e o teste no cartão quando há resistência;
 *  - no cartão de quem atacou corpo a corpo: Relampejante e Replicante;
 *  - no começo do turno: Incandescente.
 */

import { MODULO, montarEfeitosAE, obterEntrada } from "./catalogo.mjs";
import { alternarPiedosa, ativarDancarina, desativarDancarina, gastarPM, temPM } from "./automacoes.mjs";
import { dadosDoItem } from "./efeitos.mjs";
import { aplicarModeloNoUsuario } from "./rolagem.mjs";
import { esc, cartaoHTML, destinatarios, listaHTML, postar } from "./mensagens.mjs";
import { ehV14, itemDeMenu, opcoesDeRoll, paraOSistema } from "./versao.mjs";
import {
  alternarUso, confirmarLimite, danosDoEncanto, encantoDoAtor, encantoDoItem, itemEmUso, marcarLimite, usoLigado, usosDoItem
} from "./encantos-uso.mjs";
import { caixa, mesmoAndar, porUuid, tokenDoAtor, tokensDoMapa } from "./encantos-mapa.mjs";
import { ACOES, USOS, adjacentes, cdDoEncanto, emAlcanceCurto, maiorTemporario, rotulosDaAcao } from "./encantos-regras.mjs";

const { DialogV2 } = foundry.applications.api;
const GMTOOLS = "t20-hayd-gmtools";

const cdDe = (ator, atributos) => cdDoEncanto({
  tipo: ator.type, nivel: ator.system.attributes?.nivel?.value, cd: ator.system.attributes?.cd, atributos: ator.system.atributos
}, atributos);

const nomeDoTipo = tipo => String(CONFIG.T20?.damageTypes?.[tipo] ?? tipo).toLowerCase();

/* ------------------------------------------------------------------ */
/* Alvos                                                              */
/* ------------------------------------------------------------------ */

const caido = ator => (Number(ator?.system?.attributes?.pv?.value) || 0) <= 0;

/** Criaturas de pé ao lado do token (as ocultas não entram: o cartão as entregaria). */
function aoLado(token) {
  return tokensDoMapa().filter(t => t.id !== token.id && t.actor && !t.hidden && !caido(t.actor)
    && mesmoAndar(t, token) && adjacentes(caixa(t), caixa(token)));
}

function inimigosPerto(token) {
  return tokensDoMapa().filter(t => t.actor && !t.hidden && !caido(t.actor) && t.disposition * token.disposition === -1
    && mesmoAndar(t, token) && emAlcanceCurto(caixa(token), caixa(t)));
}

const mirar = tokens => canvas.tokens.setTargets(tokens.map(t => t.id));

/** Rola dano à parte já com os alvos marcados (é por eles que o cartão sabe em quem aplicar). */
async function causarDano(ator, titulo, formula, tipo, alvos) {
  const antes = [...game.user.targets].map(t => t.document);
  mirar(alvos);
  try {
    const roll = new Roll(formula, ator.getRollData(), { type: "damage", title: titulo, haydExtra: true });
    // O tipo vai em cada parcela ("2d6 + 2"), como o sistema espera para aplicar RD.
    for (const t of roll.terms) if (tipo && !("operator" in t) && !t.options.flavor) t.options.flavor = tipo;
    roll.resetFormula();
    await roll.evaluate();
    await roll.toMessage({
      speaker: ChatMessage.getSpeaker({ actor: ator }), whisper: destinatarios(ator),
      // No v14 a própria rolagem já mostra o título.
      ...(ehV14() ? {} : { flavor: titulo })
    });
    return roll.total;
  } finally { mirar(antes); }
}

/* ------------------------------------------------------------------ */
/* Cartão da peça                                                     */
/* ------------------------------------------------------------------ */

/** Antes do cartão: sem alvos marcados, o encanto de área mira nos inimigos em alcance curto. */
export function mirarParaPeca(item, usados) {
  if (item.type !== "equipamento" || game.user.targets.size) return;
  if (![...usados].some(k => ACOES[k]?.curto && encantoDoItem(item, k))) return;
  const meu = tokenDoAtor(item.actor);
  if (meu && meu.parent?.id === canvas?.scene?.id) mirar(inimigosPerto(meu));
}

/** v13: a linha do cartão só traz o nome do efeito; o que ele faz é o primeiro parágrafo da descrição. */
function oQueFaz(efeito) {
  const div = document.createElement("div");
  div.innerHTML = efeito.description ?? "";
  return (div.querySelector("p") ?? div).textContent.replace(/\s+/g, " ").trim();
}

/** Marca na mensagem o que foi usado, com a CD e o teste. */
export function marcarPeca(mensagem, item, aplicados) {
  const feitos = [];
  for (const { efeito } of aplicados) {
    const key = efeito.flags?.[MODULO]?.key;
    const def = ACOES[key];
    if (!def || feitos.some(f => f.key === key) || !encantoDoItem(item, key)) continue;
    feitos.push({
      key,
      // No v14 a linha do sistema já traz o texto do efeito.
      texto: ehV14() ? "" : oQueFaz(efeito),
      ...(def.atributo ? { teste: def.resistencia, cd: cdDe(item.actor, def.atributo) } : {})
    });
  }
  if (!feitos.length) return;
  mensagem.updateSource({ [`flags.${MODULO}.encantos`]: { peca: feitos } });
  const pede = feitos.find(f => f.teste);
  // Com o GMTools, o cartão ganha o botão do teste e o resultado por alvo.
  if (pede) game.modules.get(GMTOOLS)?.api?.pedirResistencia?.(mensagem, { txt: pede.teste, cd: pede.cd });
}

/** Texto do encanto e CD, para todos. */
export function notaDaPeca(mensagem, card) {
  const feitos = mensagem.flags?.[MODULO]?.encantos?.peca;
  if (!feitos?.length || card.querySelector(".hayd-peca-nota")) return;
  const linhas = feitos.flatMap(({ texto, teste, cd }) => [
    texto ? esc(texto) : "",
    cd ? `<b>Resistência:</b> ${teste ? `${esc(teste)} (CD ${Number(cd)})` : `CD ${Number(cd)}`}` : ""
  ]).filter(Boolean);
  if (!linhas.length) return;
  const div = document.createElement("div");
  div.className = "hayd-peca-nota";
  div.innerHTML = linhas.map(l => `<p>${l}</p>`).join("");
  const depois = card.querySelector(":scope > .card-upgrades") ?? card.querySelector(":scope > .card-header");
  if (depois) depois.after(div);
  else card.append(div);
}

/** Botões da peça: ligar e desligar os encantos de uso contínuo. */
export function botoesDaPeca(item, botao) {
  const saida = [];
  for (const u of usosDoItem(item)) {
    if (!u.emUso) continue;
    const rotulo = u.rotulo.charAt(0).toLowerCase() + u.rotulo.slice(1);
    saida.push(botao(u.icone, `${USOS[u.key].nome}: ${rotulo}`, () => alternarUso(item, u.key)));
  }
  return saida;
}

export async function receberPvTemporarios(ator, quanto) {
  const atual = Number(ator.system.attributes.pv.temp) || 0;
  const novo = maiorTemporario(atual, quanto);
  if (novo === atual) ui.notifications.info(`${ator.name} já tem ${atual} PV temporários: valores não acumulam.`);
  else await ator.update({ "system.attributes.pv.temp": novo });
  return true;
}

/** Rola o dano do encanto nos alvos marcados; sem alvo, na única criatura ao lado. */
export async function danoDaPeca(item, nome, def, { formula, tipo }) {
  const meu = tokenDoAtor(item.actor);
  const marcados = [...game.user.targets].map(t => t.document);
  // Sem alvo marcado e com uma criatura só ao lado, é ela.
  const vizinhos = !marcados.length && !def.soMarcados && meu ? aoLado(meu).filter(t => t.disposition !== meu.disposition) : [];
  const detalhe = def.titulo ? `: ${def.titulo.replace("{cd}", cdDe(item.actor, def.atributo))}` : "";
  await causarDano(item.actor, `${nome} (${item.name})${detalhe}`, formula, tipo, marcados.length ? marcados : vizinhos.length === 1 ? vizinhos : []);
  return true;
}

/** Prístino: a criatura marcada e qual das condições sai dela, ou null. */
async function escolherCondicao(condicoes) {
  const alvo = [...game.user.targets][0]?.document ?? null;
  if (!alvo?.actor) {
    ui.notifications.warn("Marque como alvo a criatura adjacente que será curada.");
    return null;
  }
  const tem = condicoes.filter(c => alvo.actor.statuses.has(c));
  if (!tem.length) {
    ui.notifications.info(`${alvo.name} não está doente, enjoado nem envenenado.`);
    return null;
  }
  let qual = tem[0];
  if (tem.length > 1) {
    qual = await DialogV2.wait({
      window: { title: `Remover de ${alvo.name}` },
      content: "<p>Qual condição?</p>",
      buttons: tem.map(c => ({ action: c, label: nomeDe(c) })), rejectClose: false
    }).catch(() => null);
    if (!qual) return null;
  }
  return { alvo, qual };
}

/** Tira a condição; na criatura de outra pessoa, o Mestre confirma pelo cartão. */
async function limparCondicao(ator, item, { alvo, qual }) {
  if (alvo.actor.isOwner) {
    await alvo.actor.toggleStatusEffect(qual, { active: false });
    return cartaoSimples(item, "pristino", `${alvo.name} não está mais com a condição ${nomeDe(qual)}.`);
  }
  await postar(ator, cartaoHTML({
    icone: "fa-solid fa-hand-sparkles",
    titulo: `Prístino: remover ${esc(nomeDe(qual))} de ${esc(alvo.name)}`,
    corpo: `<div class="hayd-itens-acoes hayd-so-mestre"><button type="button" data-hayd-acao="encanto-limpar"
      data-ator="${esc(ator.uuid)}" data-alvo="${esc(alvo.uuid)}" data-condicao="${esc(qual)}"><i class="fa-solid fa-check"></i> Remover</button></div>`
  }));
  return true;
}

export async function removerDoAlvo({ alvo, condicao }) {
  const ator = porUuid(alvo)?.actor;
  if (!ator?.isOwner) {
    ui.notifications.warn("Só o Mestre remove a condição deste alvo.");
    return false;
  }
  await ator.toggleStatusEffect(condicao, { active: false });
  return true;
}

/* ------------------------------------------------------------------ */
/* Botão direito                                                      */
/* ------------------------------------------------------------------ */

const nomeDe = condicao => game.i18n.localize(CONFIG.statusEffects.find(s => s.id === condicao)?.name ?? condicao);

function cartaoSimples(item, key, texto, custo = ACOES[key].custo) {
  return postar(item.actor, cartaoHTML({
    icone: ACOES[key].icone, titulo: `${esc(item.actor.name)}: ${esc(obterEntrada(key).nome)} (${esc(item.name)})`,
    texto: esc(texto), nota: `${custo} PM.`
  }));
}

/**
 * Cartão do sistema só com este encanto, para a condição, a CD e o teste
 * saírem como em qualquer outro uso. A peça é rolada numa cópia: a arma vira
 * equipamento, porque a ação não é um ataque.
 */
function rolarAcao(item, key, entradaId) {
  const acao = montarEfeitosAE(key, obterEntrada(key), entradaId, item, { acoes: true })
    .map(e => ({ ...paraOSistema({ ...e, disabled: false }), _id: foundry.utils.randomID() }));
  const modelos = item.effects.filter(e => e.flags?.[MODULO]?.modelo && e.flags[MODULO].entradaId === entradaId).map(e => e.toObject());
  const dados = item.toObject();
  const base = item.type === "equipamento" ? dados
    : { _id: dados._id, name: dados.name, img: dados.img, type: "equipamento", flags: dados.flags,
      system: { equipado: true, equipado2: { slot: Number(dados.system.equipado2?.slot) || 1 } } };
  const copia = new item.constructor({ ...base, effects: [...acao, ...modelos] }, { parent: item.actor });
  return copia.roll(opcoesDeRoll({ janela: false }));
}

/** Custo que depende da magia ou dos dados: o número respondido, ou 0. */
async function perguntarQuanto(titulo, pergunta) {
  const n = await DialogV2.prompt({
    window: { title: titulo },
    content: `<div class="form-group"><label>${esc(pergunta)}</label><input type="number" name="n" value="1" min="1" step="1" autofocus></div>`,
    ok: { label: "Usar", callback: (_ev, b) => Math.floor(b.form.elements.n.valueAsNumber) }
  }).catch(() => null);
  return n > 0 ? n : 0;
}

/** Usa o encanto agora: confere limite, alvo e PM, e só então gasta. */
export async function usarAcao(item, key, indice = 0) {
  const def = ACOES[key];
  const ator = item.actor;
  const achado = def && encantoDoItem(item, key);
  if (!achado) {
    ui.notifications.warn(`Equipe ${item.name} para usar o encanto.`);
    return false;
  }
  const { nome } = obterEntrada(key);
  const id = achado.reg.id;
  if (def.limite && !(await confirmarLimite(item, id, def.limite, nome))) return false;
  const custo = def.custo * (def.pergunta ? await perguntarQuanto(nome, def.pergunta) : 1);
  if (!custo || !temPM(ator, custo)) return false;
  if (def.pvTemp && (Number(ator.system.attributes.pv.temp) || 0) >= def.pvTemp) {
    ui.notifications.info(`${ator.name} já tem ${ator.system.attributes.pv.temp} PV temporários: valores não acumulam.`);
    return false;
  }
  const cura = def.remove ? await escolherCondicao(def.remove) : null;
  if (def.remove && !cura) return false;

  if (def.pvTemp || def.remove || def.dano || def.feito) {
    if (!(await gastarPM(ator, custo))) return false;
    if (def.pvTemp) {
      await receberPvTemporarios(ator, def.pvTemp);
      await cartaoSimples(item, key, `${def.pvTemp} PV temporários até o fim da cena.`);
    } else if (def.remove) await limparCondicao(ator, item, cura);
    else if (def.dano) await danoDaPeca(item, nome, def, danosDoEncanto(item, key, id)[indice]);
    else {
      if (def.modelo) await aplicarModeloNoUsuario(item, ator, def.modelo);
      if (def.levanta && ator.system.attributes.pv.value <= 0) await ator.update({ "system.attributes.pv.value": 1 });
      await cartaoSimples(item, key, def.feito, custo);
    }
  } else if (!(await rolarAcao(item, key, id))) return false; // o sistema gasta o PM do cartão
  if (def.limite) await marcarLimite(item, id, def.limite);
  return true;
}

/** Encantos de usar na hora deste item: [{ key, indice, icone, rotulo }]. */
export function acoesDoItem(item) {
  if (!item?.actor || !item.flags?.[MODULO]) return [];
  return Object.entries(ACOES).flatMap(([key, def]) => {
    const achado = encantoDoItem(item, key);
    if (!achado) return [];
    const danos = danosDoEncanto(item, key, achado.reg.id);
    return rotulosDaAcao(key).map((rotulo, indice) => ({
      key, indice, icone: def.icone,
      // "2d6 de ácido", "devolver 2d6": com o dano trocado na ficha, o menu acompanha.
      rotulo: def.dano && danos[indice].formula !== def.dano[indice][0] ? rotulo.replace(def.dano[indice][0], danos[indice].formula) : rotulo
    }));
  });
}

/** Dançarina e Piedosa guardam o liga e desliga na própria arma. */
function alternaveisDaArma(item) {
  const saida = [];
  const danca = encantoDoItem(item, "dancarina");
  if (danca) {
    const { id } = danca.reg;
    const ativa = !!dadosDoItem(item).estado[id]?.ativa;
    saida.push({ icone: "fa-solid fa-feather-pointed", rotulo: ativa ? "Dançarina: encerrar" : "Dançarina: soltar a arma (1 PM)",
      usar: () => (ativa ? desativarDancarina(item, id) : ativarDancarina(item, id)) });
  }
  const piedosa = encantoDoItem(item, "piedosa");
  if (piedosa) {
    const { id } = piedosa.reg;
    saida.push({ icone: "fa-solid fa-dove", rotulo: `Piedosa: ${dadosDoItem(item).estado[id]?.inativa ? "ativar" : "desativar"} (1 PM)`,
      usar: () => alternarPiedosa(item, id) });
  }
  return saida;
}

export function opcoesMenuAcoes(item, menuItems) {
  if (!item?.isOwner || !itemEmUso(item)) return;
  for (const { icone, rotulo, usar } of alternaveisDaArma(item)) {
    menuItems.push(itemDeMenu({ name: rotulo, icon: `<i class="${icone}"></i>`, callback: usar }));
  }
  for (const { key, indice, icone, rotulo } of acoesDoItem(item)) {
    menuItems.push(itemDeMenu({
      name: `${obterEntrada(key).nome}: ${rotulo}`, icon: `<i class="${icone}"></i>`, callback: () => usarAcao(item, key, indice)
    }));
  }
}

/* ------------------------------------------------------------------ */
/* Atingido corpo a corpo: Relampejante e Replicante                  */
/* ------------------------------------------------------------------ */

/** O Relampejante só reage enquanto está ligado. */
export function relampejanteLigado(ator) {
  const achado = encantoDoAtor(ator, "relampejante");
  return achado && usoLigado(achado.item, achado.reg.id) ? achado : null;
}

/**
 * Faixas de quem foi atacado corpo a corpo.
 * @param {object} def  { autor, tipoDoDano, acertou, faixa, botao, descontar }
 */
export function revides(ator, { autor, tipoDoDano, acertou, faixa, botao, descontar }) {
  const saida = [];
  const atacante = autor?.name ?? "quem atacou";
  const raio = relampejanteLigado(ator);
  if (raio) {
    const [{ formula, tipo }] = danosDoEncanto(raio.item, "relampejante", raio.reg.id);
    saida.push(faixa({
      icone: USOS.relampejante.icone,
      texto: `<b>Relampejante</b> de ${esc(ator.name)}: ${esc(atacante)} sofre ${formula} de ${nomeDoTipo(tipo)}.`,
      botao: botao(USOS.relampejante.icone, `Rolar ${formula}`, async () => {
        await causarDano(ator, `Relampejante (${raio.item.name})`, formula, tipo, autor ? [autor] : []);
        return true;
      })
    }));
  }
  const espinhos = acertou === false ? null : encantoDoAtor(ator, "replicante");
  if (espinhos) {
    const [{ formula, tipo }] = danosDoEncanto(espinhos.item, "replicante", espinhos.reg.id);
    saida.push(faixa({
      icone: "fa-solid fa-khanda",
      texto: `<b>Replicante</b> de ${esc(ator.name)}`,
      botao: botao("fa-solid fa-khanda", `Devolver e reduzir ${formula} (1 PM)`, async () => {
        if (!(await gastarPM(ator, 1))) return false;
        const total = await causarDano(ator, `Replicante (${espinhos.item.name})`, formula, tipo || tipoDoDano, autor ? [autor] : []);
        await descontar(espinhos.item, total);
        return true;
      })
    }));
  }
  return saida;
}

/* ------------------------------------------------------------------ */
/* Começo do turno: Incandescente                                     */
/* ------------------------------------------------------------------ */

const danoDasLabaredas = item => danosDoEncanto(item, "incandescente", encantoDoItem(item, "incandescente")?.reg.id)[0];

/** Com alguém ao lado, o cartão traz o dano pronto para rolar. */
export async function avisarLabaredas(ator, efeito) {
  const meu = tokenDoAtor(ator);
  const vizinhos = meu ? aoLado(meu) : [];
  if (!vizinhos.length) return;
  const { itemId } = efeito.flags[MODULO];
  const { formula, tipo } = danoDasLabaredas(ator.items.get(itemId));
  await postar(ator, cartaoHTML({
    icone: USOS.incandescente.icone,
    titulo: `${esc(ator.name)}: labaredas da Incandescente`,
    texto: `Criaturas adjacentes sofrem ${formula} de ${nomeDoTipo(tipo)}.`,
    corpo: `${listaHTML(vizinhos.map(t => ({ img: t.texture?.src, nome: t.name })))}
      <div class="hayd-itens-acoes"><button type="button" data-hayd-acao="encanto-labaredas" data-ator="${esc(ator.uuid)}" data-item="${itemId}">
        <i class="${USOS.incandescente.icone}"></i> Rolar ${formula}</button></div>`
  }));
}

export async function rolarLabaredas(ator, { item: itemId }) {
  const item = ator.items.get(itemId);
  const meu = tokenDoAtor(ator);
  const { formula, tipo } = danoDasLabaredas(item);
  await causarDano(ator, `Incandescente${item ? ` (${item.name})` : ""}`, formula, tipo, meu ? aoLado(meu) : []);
  return true;
}

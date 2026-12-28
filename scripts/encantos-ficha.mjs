/**
 * t20-hayd-itens | encantos-ficha.mjs
 * Encantos que valem sozinhos, sem botão:
 *  - Fantasmagórico, Arbóreo, Reanimador e Luminescente põem a magia na
 *    ficha enquanto o item está equipado (quem já a conhece paga 1 PM a menos);
 *  - Embusteiro e Inquisidor mudam para quem tem Magia Discreta e Devoto Fiel;
 *  - Compacto zera os espaços do item e devolve o valor ao sair;
 *  - item desequipado encerra o encanto que estava ligado nele.
 */

import { MODULO, itemElegivel } from "./catalogo.mjs";
import { dadosDoItem, definirEstado, limparOrfaos, reconstruirEntrada, registroAtivo } from "./efeitos.mjs";
import { especialLigado } from "./automacoes.mjs";
import { apagarChave } from "./versao.mjs";
import { normalizarNome } from "./regras.mjs";
import { desligarUso, encantoDoItem, usosDoItem } from "./encantos-uso.mjs";
import {
  ACOES, CONHECE, MAGIAS, USOS, conhece, espacosDoCompacto, planoDeMagias
} from "./encantos-regras.mjs";

/* ------------------------------------------------------------------ */
/* Compacto                                                           */
/* ------------------------------------------------------------------ */

async function sincronizarEspacos(item) {
  if (item.system?.espacos === undefined) return;
  const original = item.flags?.[MODULO]?.espacosOriginal;
  const ligado = especialLigado("compacto") && !!registroAtivo(item, "compacto");
  const muda = espacosDoCompacto({ ligado, espacos: item._source.system.espacos, original });
  if (!muda) return;
  await item.update({
    "system.espacos": muda.espacos,
    ...(muda.original === null
      ? apagarChave(`flags.${MODULO}.espacosOriginal`)
      : { [`flags.${MODULO}.espacosOriginal`]: muda.original })
  });
}

/* ------------------------------------------------------------------ */
/* O que o personagem já conhece                                      */
/* ------------------------------------------------------------------ */

const ehDeEncanto = item => !!item.flags?.[MODULO]?.magiaDeEncanto;

/** Magias e poderes do próprio personagem (sem os que vieram de encanto ou de dose). */
const itensProprios = ator => ator.items.filter(i => ["magia", "poder"].includes(i.type)
  && !ehDeEncanto(i) && !i.flags?.[MODULO]?.doseTemporaria);

async function sincronizarConhecimento(item, proprios) {
  const d = dadosDoItem(item);
  for (const reg of d.encantos) {
    const alvo = CONHECE[reg.key];
    if (!alvo) continue;
    const tem = conhece(proprios, alvo);
    if (tem !== !!d.estado[reg.id]?.conhece) await definirEstado(item, reg.id, { conhece: tem });
  }
}

/* ------------------------------------------------------------------ */
/* Magias do item na ficha                                            */
/* ------------------------------------------------------------------ */

async function magiaDoCompendio(nome) {
  const pacote = game.packs.get("tormenta20.magias");
  const indice = await pacote?.getIndex();
  const alvo = normalizarNome(nome);
  const achado = indice?.find(i => normalizarNome(i.name) === alvo);
  return achado ? (await pacote.getDocument(achado._id)).toObject() : null;
}

async function sincronizarMagias(ator, proprios) {
  const emUso = [];
  for (const item of ator.items) {
    for (const key of Object.keys(MAGIAS)) if (encantoDoItem(item, key)) emUso.push({ itemId: item.id, key });
  }
  const existentes = ator.items.filter(ehDeEncanto);
  if (!emUso.length && !existentes.length) return;

  const { criar, apagar } = planoDeMagias(emUso, proprios, existentes);
  if (apagar.length) await ator.deleteEmbeddedDocuments("Item", apagar);
  const novas = [];
  for (const { id, itemId, key, magia, atributo } of criar) {
    const dados = await magiaDoCompendio(magia);
    if (!dados) {
      ui.notifications.warn(`${ator.items.get(itemId)?.name}: a magia ${magia} não foi encontrada nos compêndios do sistema.`);
      continue;
    }
    delete dados.folder;
    delete dados.ownership;
    dados._id = id;
    if (atributo) foundry.utils.setProperty(dados, "system.resistencia.atributo", atributo);
    foundry.utils.setProperty(dados, `flags.${MODULO}.magiaDeEncanto`, { itemId, key });
    novas.push(dados);
  }
  // Outro cliente pode ter criado as mesmas magias enquanto o compêndio abria.
  const faltam = novas.filter(n => !ator.items.get(n._id));
  if (faltam.length) await ator.createEmbeddedDocuments("Item", faltam, { keepId: true });
}

/* ------------------------------------------------------------------ */
/* Sincronização da ficha                                             */
/* ------------------------------------------------------------------ */

const TIPOS_DE_ATOR = ["character", "npc"]; // vendedores e depósitos não lançam magia

export async function sincronizarFicha(ator) {
  if (!ator || ator.pack || !TIPOS_DE_ATOR.includes(ator.type)) return;
  const proprios = itensProprios(ator);
  for (const item of ator.items.filter(i => i.flags?.[MODULO]?.encantos?.length || ehCompactado(i))) {
    await sincronizarItem(item, proprios);
  }
  await sincronizarMagias(ator, proprios);
}

const ehCompactado = item => item.flags?.[MODULO]?.espacosOriginal !== undefined;

async function sincronizarItem(item, proprios) {
  await sincronizarEspacos(item);
  await sincronizarConhecimento(item, proprios);
  for (const uso of usosDoItem(item)) if (uso.ligado && !uso.emUso) await desligarUso(item, uso.key);
}

/* Várias mudanças seguidas (equipar troca dois itens, a ficha importa trinta)
 * viram uma sincronização só, e nunca duas ao mesmo tempo no mesmo ator. */
const agendados = new Map();

function agendar(ator) {
  const atual = agendados.get(ator.uuid) ?? { fila: Promise.resolve() };
  clearTimeout(atual.relogio);
  atual.relogio = setTimeout(() => {
    atual.fila = atual.fila.then(() => sincronizarFicha(ator)).catch(err =>
      console.error(`${MODULO} | Falha ao sincronizar os encantos de ${ator.name}`, err));
  }, 120);
  agendados.set(ator.uuid, atual);
}

/** createItem, updateItem e deleteItem: só o cliente que fez a mudança age. */
export function aoMudarItem(item, userId, { apagado = false } = {}) {
  if (game.user.id !== userId || item.pack || item.flags?.[MODULO]?.doseTemporaria) return;
  const comEncanto = !!item.flags?.[MODULO]?.encantos?.length || ehCompactado(item) || ehDeEncanto(item);
  const ator = item.parent;
  if (ator?.documentName === "Actor") {
    // Sem o último encanto, o item ainda pode ter deixado uma magia na ficha.
    const deuMagia = () => ator.items.some(i => i.flags?.[MODULO]?.magiaDeEncanto?.itemId === item.id);
    if (comEncanto || ["magia", "poder"].includes(item.type) || deuMagia()) agendar(ator);
  } else if (comEncanto && !apagado && itemElegivel(item)) {
    sincronizarEspacos(item).catch(err => console.error(`${MODULO} | Falha ao ajustar os espaços`, err));
  }
}

/* ------------------------------------------------------------------ */
/* Itens que já tinham os encantos                                    */
/* ------------------------------------------------------------------ */

/** Encantos (e melhorias) que ganharam efeito numa versão: precisam ser refeitos uma vez. */
const REFAZER = new Set([
  "arremesso", "cacadora", "escorregadio", "ancorada", "enraizada", "resiliente", "purificador", "arboreo",
  "reanimador", "luminescente", "embusteiro", "emergencial", "incriminador", "inquisidor", "retaliador", "traicoeiro",
  // versão 2: só aparecem (ou se marcam) nas magias em que valem
  "belico", "chocante", "clemente", "contido", "escultor", "frugal", "glacial", "inflamavel", "verdugo", "energetico", "poderoso", "majestoso",
  "caustica", "incandescente", "relampejante", "replicante",
  // versão 3: bônus de situação vira opção na rolagem, em vez de somar sempre ou ficar só no texto
  "abascanto", "abencoado", "esmerico", "pristino", "madeira-tollon", "cristal-de-sol",
  "deslumbrante", "autoritario", "imaculado", "insinuante",
  // versão 4: usados pelo botão direito, saem da janela de uso e de ataque
  ...Object.keys(ACOES), "polida",
  // versão 5: idem; o Geomântico passa a pôr a magia na ficha
  "dancarina", "geomantico",
  // versão 6: Escorregadio e Enraizada (acima) aparecem também no ataque
  // versão 7: preenchem a Fortificação do T20 Hayd GMTools
  "fortificado", "aco-rubi",
  // versão 8: a Fortificação passa a valer em ficha sem o campo gravado; média dos dados na janela da magia
  "khalmyrita"
]);
const TODOS = new Set([...REFAZER, "compacto", ...Object.keys(MAGIAS), ...Object.keys(USOS)]);

export async function refazerEncantos(itens) {
  const atores = new Set();
  for (const item of itens) {
    await limparOrfaos(item);
    const entradas = ["encantos", "melhorias", "materiais"].flatMap(zona =>
      (item.flags?.[MODULO]?.[zona] ?? []).filter(reg => TODOS.has(reg.key)).map(reg => ({ zona, reg })));
    if (!entradas.length) continue;
    for (const { zona, reg } of entradas) if (REFAZER.has(reg.key)) await reconstruirEntrada(item, zona, reg.id);
    if (item.actor) atores.add(item.actor);
    else await sincronizarEspacos(item);
  }
  for (const ator of atores) await sincronizarFicha(ator);
}

/** Texto do painel da aba para os encantos que valem sozinhos. */
export function painelPassivo(item, reg) {
  const estado = dadosDoItem(item).estado[reg.id] ?? {};
  if (MAGIAS[reg.key]) {
    const { magia } = MAGIAS[reg.key];
    if (estado.conhece) return { icone: "fa-solid fa-book-open", texto: `${magia}: já está na ficha, custa 1 PM a menos.` };
    return { icone: "fa-solid fa-book-open", texto: `Com o item equipado, ${magia} entra nas magias da ficha.` };
  }
  if (reg.key === "compacto") {
    const original = item.flags?.[MODULO]?.espacosOriginal;
    return original === undefined ? null : { icone: "fa-solid fa-box", texto: `Sem o encanto, ocupa ${original} espaço(s).` };
  }
  return null;
}

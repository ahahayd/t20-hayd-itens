/**
 * Itens não identificados.
 *
 * O Mestre usa "Tornar não identificado" no menu de contexto do item: o nome
 * vira um generico ("Arma não identificada", "Poção não identificada"...) e
 * a descrição vira a descrição para não identificados. O nome, a descrição
 * e os nomes dos efeitos originais vão para um depósito do Mestre (um
 * compêndio de mundo sem acesso para jogadores); no item fica só a flag
 * `naoIdentificado` com { ref, categoria, cd }. Os efeitos passam a se chamar
 * "Efeito desconhecido" e continuam funcionando. Itens escondidos no formato
 * antigo (nome e descrição na própria flag) seguem funcionando e migram ao
 * identificar.
 *
 * Para identificar: o Mestre usa "Tornar identificado" (menu ou faixa na
 * ficha do item). Quem tem o item pode "Tentar identificar": escolhe a
 * perícia (Misticismo por padrão), rola, e o resultado vai para o chat. Só o
 * Mestre vê a CD da categoria (Tormenta20, p. 121: menor 20, médio 25, maior
 * 30) e o botão para identificar; nada se identifica sozinho.
 */

import { apagarChave, ehV14 } from "./versao.mjs";

export const FLAG_NAO_IDENTIFICADO = "naoIdentificado";
export const CD_POR_CATEGORIA = { menor: 20, medio: 25, maior: 30 };

/** Chave do nome generico pelo tipo do item. */
export function chaveDoNomeGenerico({ tipo, tipoEquip = "", nome = "" }) {
  if (tipo === "arma") return /muni[cç][aã]o|flecha|virote|bala/i.test(nome) ? "municao" : "arma";
  if (tipo === "equipamento") {
    if (tipoEquip === "escudo") return "escudo";
    if (tipoEquip === "leve" || tipoEquip === "pesada") return "armadura";
    if (tipoEquip === "esoterico") return "esoterico";
    return "acessorio";
  }
  if (tipo === "consumivel") {
    if (/po[cç][aã]o|[oó]leo|elixir/i.test(nome)) return "pocao";
    if (/pergaminho/i.test(nome)) return "pergaminho";
    return "consumivel";
  }
  return "objeto";
}

export function cdDaCategoria(categoria) {
  return CD_POR_CATEGORIA[categoria] ?? 20;
}

/** O jogador atual deve ver o item como não identificado? (Mestre sempre vê tudo.) */
export function ocultoParaMim(item) {
  const marcado = !!item?.flags?.["t20-hayd-itens"]?.[FLAG_NAO_IDENTIFICADO];
  if (!marcado) return false;
  return !globalThis.game?.user?.isGM;
}

/* ------------------------------------------------------------------ */
/* Foundry                                                            */
/* ------------------------------------------------------------------ */

const MODULO = "t20-hayd-itens";

const NOMES_GENERICOS = {
  arma: "Arma não identificada",
  municao: "Munição não identificada",
  escudo: "Escudo não identificado",
  armadura: "Armadura não identificada",
  esoterico: "Item esotérico não identificado",
  acessorio: "Acessório não identificado",
  pocao: "Poção não identificada",
  pergaminho: "Pergaminho não identificado",
  consumivel: "Consumível não identificado",
  objeto: "Objeto não identificado"
};

const DESCRICAO_PADRAO = "<p>Este item tem uma aura mágica, mas seus poderes ainda não foram identificados.</p>";

const esc = (valor) => foundry.utils.escapeHTML(String(valor ?? ""));

function nomeGenerico(item) {
  return NOMES_GENERICOS[chaveDoNomeGenerico({ tipo: item.type, tipoEquip: item.system?.tipo, nome: item.name })];
}

/* ------------------------------------------------------------------ */
/* Depósito do Mestre                                                  */
/* ------------------------------------------------------------------ */

/*
 * Todo documento de mundo (JournalEntry, settings, flags, mensagens) vai
 * inteiro para todos os clientes na conexão. Um compêndio de mundo não: o
 * cliente recebe só o índice, e com acesso NENHUM para jogadores ele nem
 * aparece na barra lateral. É o lugar mais reservado que o Foundry oferece.
 */
export const EFEITO_OCULTO = "Efeito desconhecido";
const PACOTE = "hayd-itens-deposito";
const ID_PACOTE = `world.${PACOTE}`;

async function documentoDoDeposito({ criar = false } = {}) {
  if (!game.user.isGM) return null;
  let pack = game.packs.get(ID_PACOTE);
  if (!pack && criar) {
    const Compendio = foundry.documents?.collections?.CompendiumCollection ?? globalThis.CompendiumCollection;
    pack = await Compendio.createCompendium({
      type: "JournalEntry", name: PACOTE, label: "Hayd Itens: depósito do Mestre",
      ownership: { PLAYER: "NONE", TRUSTED: "NONE", ASSISTANT: "OWNER" }
    });
  }
  if (!pack) return null;
  if (pack.locked) await pack.configure({ locked: false });
  let doc = (await pack.getDocuments())[0];
  if (!doc && criar) {
    doc = await CONFIG.JournalEntry.documentClass.create({ name: "Itens não identificados" }, { pack: ID_PACOTE });
  }
  return doc ?? null;
}

/** Dados verdadeiros de um item escondido (só o Mestre consegue ler). */
export async function lerOriginal(guardado) {
  if (!guardado) return null;
  if (guardado.nome !== undefined) return guardado; // formato antigo
  if (!guardado.ref) return null;
  const doc = await documentoDoDeposito();
  return doc?.getFlag(MODULO, `itens.${guardado.ref}`) ?? null;
}

/** Efeitos no ator vindos deste item (v13 os cria no ator). */
function efeitosDoItemNoAtor(item) {
  const ator = item.actor;
  if (!ator) return [];
  return [...ator.effects].filter((e) => e.flags?.[MODULO]?.itemId === item.id || (e.origin && e.origin === item.uuid));
}

function mapaDeEfeitos(efeitos) {
  const mapa = {};
  for (const e of efeitos) mapa[e.id] = { name: e.name, description: e.description ?? "" };
  return mapa;
}

async function renomearEfeitos(dono, mapa) {
  const updates = Object.entries(mapa)
    .filter(([id]) => dono.effects.has(id))
    .map(([_id, dados]) => ({ _id, ...dados }));
  if (updates.length) await dono.updateEmbeddedDocuments("ActiveEffect", updates, { render: false });
}

export async function tornarNaoIdentificado(item) {
  const generico = nomeGenerico(item);
  const descricaoAtual = item.system?.description?.unidentified || DESCRICAO_PADRAO;
  const resposta = await foundry.applications.api.DialogV2.wait({
    window: { title: `Tornar não identificado: ${item.name}`, icon: "fa-solid fa-eye-slash" },
    position: { width: 480 },
    content: `<div class="form-group"><label>Nome para os jogadores</label>
        <div class="form-fields"><input type="text" name="nome" value="${esc(generico)}"></div></div>
      <div class="form-group"><label>Categoria (CD de Misticismo)</label>
        <div class="form-fields"><select name="categoria">
          <option value="menor">Item mágico menor (CD 20)</option>
          <option value="medio">Item mágico médio (CD 25)</option>
          <option value="maior">Item mágico maior (CD 30)</option>
        </select></div></div>
      <div class="form-group stacked"><label>Descrição para os jogadores</label>
        <textarea name="descricao" rows="4">${esc(descricaoAtual)}</textarea></div>
      <p class="hint">O nome, a descrição, as melhorias e os encantos originais ficam guardados. O item continua funcionando; só a informação fica escondida dos jogadores.</p>`,
    buttons: [{
      action: "ok", label: "Esconder", icon: "fa-solid fa-eye-slash", default: true,
      callback: (_evento, botao) => ({
        nome: botao.form.elements.nome.value.trim() || generico,
        categoria: botao.form.elements.categoria.value,
        descricao: botao.form.elements.descricao.value
      })
    }, { action: "cancelar", label: "Cancelar", callback: () => null }],
    rejectClose: false
  }).catch(() => null);
  if (!resposta) return;

  const deposito = await documentoDoDeposito({ criar: true }).catch((err) => { console.error(err); return null; });
  if (!deposito) return ui.notifications.error("Não foi possível criar o depósito do Mestre; o item não foi escondido.");

  const noAtor = efeitosDoItemNoAtor(item);
  const ref = foundry.utils.randomID();
  await deposito.update({
    [`flags.${MODULO}.itens.${ref}`]: {
      nome: item.name,
      descricao: item.system?.description?.value ?? "",
      efeitos: mapaDeEfeitos(item.effects),
      efeitosAtor: mapaDeEfeitos(noAtor)
    }
  });
  await item.update({
    name: resposta.nome,
    "system.description.value": resposta.descricao,
    [`flags.${MODULO}.${FLAG_NAO_IDENTIFICADO}`]: {
      ref,
      categoria: resposta.categoria,
      cd: cdDaCategoria(resposta.categoria)
    }
  });
  const oculto = { name: EFEITO_OCULTO, description: "" };
  await renomearEfeitos(item, Object.fromEntries([...item.effects].map((e) => [e.id, oculto])));
  if (item.actor) await renomearEfeitos(item.actor, Object.fromEntries(noAtor.map((e) => [e.id, oculto])));
}

export async function identificar(item, { aviso = true } = {}) {
  const guardado = item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  if (!guardado || !game.user.isGM) return;
  const original = await lerOriginal(guardado);
  if (!original) {
    return ui.notifications.error(`Não achei no depósito do Mestre os dados verdadeiros de ${item.name}.`);
  }
  await item.update({
    name: original.nome,
    "system.description.value": original.descricao,
    ...apagarChave(`flags.${MODULO}.${FLAG_NAO_IDENTIFICADO}`)
  });
  await renomearEfeitos(item, original.efeitos ?? {});
  if (item.actor) await renomearEfeitos(item.actor, original.efeitosAtor ?? {});
  // Efeitos do módulo criados enquanto o item estava escondido nasceram com
  // o nome genérico: refaz a partir do catálogo.
  const sobrou = (e) => e.name === EFEITO_OCULTO && e.flags?.[MODULO]?.entradaId;
  if ([...item.effects].some(sobrou) || efeitosDoItemNoAtor(item).some(sobrou)) {
    const { reconstruirItem } = await import("./efeitos.mjs");
    await reconstruirItem(item);
  }
  // A entrada do depósito fica: cópias do item (arrastado para outra ficha)
  // compartilham a mesma ref.
  if (aviso) {
    await ChatMessage.create({
      content: `<p><i class="fa-solid fa-wand-sparkles"></i> <strong>${esc(original.nome)}</strong> foi identificado.</p>`,
      speaker: ChatMessage.getSpeaker({ actor: item.actor })
    });
  }
}

export function totalDaRolagem(resultado) {
  if (typeof resultado?.total === "number") return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === "number" ? rolagem.total : null;
}

const FLAG_TENTATIVA = "tentativaIdentificar";

/** Nome da perícia; as criadas na ficha (outros Ofícios) só têm nome no ator. */
export function rotuloDaPericia(chave, ator = null) {
  const def = CONFIG.T20?.pericias?.[chave];
  return game.i18n.localize(def?.label ?? ator?.system?.pericias?.[chave]?.label ?? chave);
}

/** Pergunta a perícia do teste. Misticismo vem marcada; vale qualquer uma. */
async function escolherPericia(ator) {
  const pericias = Object.entries(ator.system?.pericias ?? {})
    .map(([chave, dados]) => ({ chave, rotulo: rotuloDaPericia(chave), valor: Number(dados?.value) || 0 }))
    .sort((a, b) => a.rotulo.localeCompare(b.rotulo));
  if (!pericias.length) return null;
  const opcoes = pericias.map((p) => `<option value="${esc(p.chave)}" ${p.chave === "mist" ? "selected" : ""}>${esc(p.rotulo)} (${p.valor >= 0 ? "+" : ""}${p.valor})</option>`).join("");
  return foundry.applications.api.DialogV2.wait({
    window: { title: "Tentar identificar", icon: "fa-solid fa-magnifying-glass" },
    position: { width: 380 },
    content: `<div class="form-group"><label>Perícia</label>
        <div class="form-fields"><select name="pericia">${opcoes}</select></div></div>
      <p class="hint">Normalmente Misticismo; Religião para itens divinos. O Mestre decide se o resultado basta.</p>`,
    buttons: [{
      action: "rolar", label: "Rolar", icon: "fa-solid fa-dice-d20", default: true,
      callback: (_evento, botao) => botao.form.elements.pericia.value
    }, { action: "cancelar", label: "Cancelar", callback: () => null }],
    rejectClose: false
  }).catch(() => null);
}

/**
 * Quem tem o item rola a perícia escolhida. O resultado vai para o chat; o
 * Mestre vê a CD guardada e decide se identifica.
 */
export async function tentarIdentificar(item) {
  const guardado = item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  const ator = item.actor;
  if (!guardado || !ator?.isOwner) return;
  const pericia = await escolherPericia(ator);
  if (!pericia) return;
  // message: false devolve só a Roll; ela vai anexada ao cartão do módulo,
  // numa mensagem só.
  const resultado = await ator.rollPericia(pericia, { event: new MouseEvent("click"), message: false });
  const total = totalDaRolagem(resultado);
  if (total === null) return;
  const rolagem = resultado instanceof Roll ? resultado : (resultado?.rolls?.[0] ?? null);
  const dados = {
    content: "",
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    flavor: `Identificar: ${esc(rotuloDaPericia(pericia))}`,
    rolls: rolagem ? [rolagem] : [],
    flags: { [MODULO]: { [FLAG_TENTATIVA]: { itemUuid: item.uuid, total, pericia } } }
  };
  if (ehV14()) ChatMessage.applyMode(dados);
  else ChatMessage.applyRollMode(dados, game.settings.get("core", "rollMode"));
  return ChatMessage.create(dados);
}

/**
 * Cartão da tentativa: todos veem quem tentou, com que perícia e o total; o
 * Mestre vê também a CD, se passou e o botão "Tornar identificado".
 */
export function aoRenderizarMensagemIdentificacao(mensagem, html) {
  const dados = mensagem.getFlag?.(MODULO, FLAG_TENTATIVA);
  if (!dados) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  const conteudo = raiz?.querySelector?.(".message-content");
  if (!conteudo || conteudo.querySelector(".t20i-identificar-chat")) return;

  const item = fromUuidSync(dados.itemUuid);
  const guardado = item?.getFlag?.(MODULO, FLAG_NAO_IDENTIFICADO);
  const ator = item?.actor;
  const bloco = document.createElement("div");
  bloco.className = "t20i-identificar-chat";
  const linha = `<div class="t20i-identificar-linha"><i class="fa-solid fa-magnifying-glass"></i>
      <span><b>${esc(ator?.name ?? mensagem.speaker?.alias ?? "")}</b> tentou identificar <b>${esc(item?.name ?? "o item")}</b>
      com ${esc(rotuloDaPericia(dados.pericia))}</span><strong class="t20i-identificar-total">${Number(dados.total)}</strong></div>`;

  let rodape;
  if (!guardado) {
    rodape = `<div class="t20i-identificar-estado ok"><i class="fa-solid fa-eye"></i> Item identificado.</div>`;
  } else if (game.user.isGM) {
    const passou = Number(dados.total) >= Number(guardado.cd);
    rodape = `<div class="t20i-identificar-estado ${passou ? "ok" : "falha"}">
        <i class="fa-solid ${passou ? "fa-check" : "fa-xmark"}"></i>
        CD ${Number(guardado.cd)}: ${passou ? "passou" : "não passou"} <small>(só o Mestre vê)</small></div>
      <button type="button" class="t20i-identificar-botao"><i class="fa-solid fa-eye"></i> Tornar identificado</button>`;
  } else {
    rodape = `<div class="t20i-identificar-estado"><i class="fa-solid fa-hourglass-half"></i> O Mestre decide se o item é identificado.</div>`;
  }
  bloco.innerHTML = linha + rodape;
  // Com a rolagem anexada, o Foundry desenha os dados no conteúdo: o cartão
  // vai por cima. Mensagens antigas (sem rolagem) trocam o texto.
  if (mensagem.rolls?.length) conteudo.prepend(bloco);
  else conteudo.replaceChildren(bloco);
  bloco.querySelector(".t20i-identificar-botao")?.addEventListener("click", async (ev) => {
    ev.preventDefault();
    ev.currentTarget.disabled = true;
    const alvo = await fromUuid(dados.itemUuid);
    if (alvo) await identificar(alvo);
    ui.chat?.updateMessage?.(mensagem);
  });
}

const FISICOS = ["arma", "equipamento", "consumivel", "tesouro"];

/** Opções do menu de contexto do item na ficha. */
export function opcoesMenuIdentificacao(item, menuItems, itemDeMenu) {
  if (!FISICOS.includes(item?.type)) return;
  const marcado = !!item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  if (game.user.isGM) {
    menuItems.push(itemDeMenu(marcado
      ? { name: "Tornar identificado", icon: '<i class="fa-solid fa-eye"></i>', callback: () => identificar(item) }
      : { name: "Tornar não identificado", icon: '<i class="fa-solid fa-eye-slash"></i>', callback: () => tornarNaoIdentificado(item) }));
  }
  if (marcado && item.actor?.isOwner && !game.user.isGM) {
    menuItems.push(itemDeMenu({ name: "Tentar identificar", icon: '<i class="fa-solid fa-magnifying-glass"></i>', callback: () => tentarIdentificar(item) }));
  }
}

/** Faixa no topo da ficha de um item não identificado, com o botão de quem pode agir. */
function faixaNaFicha(raiz, item) {
  if (raiz.querySelector(".t20i-identificar-faixa")) return;
  const gm = game.user.isGM;
  if (!gm && !item.actor?.isOwner) return;
  const faixa = document.createElement("div");
  faixa.className = "t20i-identificar-faixa";
  const guardado = item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  // O Mestre vê o nome e a descrição verdadeiros aqui (os campos da ficha
  // mostram o que os jogadores veem, e editá-los muda só isso).
  faixa.innerHTML = gm
    ? `<span><i class="fa-solid fa-eye-slash"></i> Não identificado para os jogadores (CD ${Number(guardado?.cd) || 20})</span>
       <button type="button" data-acao="identificar"><i class="fa-solid fa-eye"></i> Tornar identificado</button>
       <details class="t20i-identificar-real"><summary>Item verdadeiro: <b class="t20i-identificar-nome"></b></summary><div class="t20i-identificar-descricao"></div></details>`
    : `<span><i class="fa-solid fa-eye-slash"></i> Item não identificado</span>
       <button type="button" data-acao="tentar"><i class="fa-solid fa-magnifying-glass"></i> Tentar identificar</button>`;
  if (gm) {
    // O original mora no depósito do Mestre (ou na flag, no formato antigo).
    lerOriginal(guardado).then((original) => {
      if (!original) return;
      faixa.querySelector(".t20i-identificar-nome").textContent = original.nome ?? "";
      if (!original.descricao) return;
      const alvo = faixa.querySelector(".t20i-identificar-descricao");
      const enriquecer = foundry.applications?.ux?.TextEditor?.implementation?.enrichHTML ?? globalThis.TextEditor?.enrichHTML;
      return Promise.resolve(enriquecer ? enriquecer.call(foundry.applications?.ux?.TextEditor?.implementation ?? TextEditor, original.descricao, { relativeTo: item, async: true }) : original.descricao)
        .then((html) => { alvo.innerHTML = html; })
        .catch(() => { alvo.innerHTML = original.descricao; });
    }).catch((err) => console.error(err));
  }
  faixa.querySelector("button").addEventListener("click", (ev) => {
    ev.preventDefault();
    if (ev.currentTarget.dataset.acao === "identificar") identificar(item);
    else tentarIdentificar(item);
  });
  const cabecalho = raiz.querySelector(".sheet-header");
  if (cabecalho) cabecalho.after(faixa);
  else raiz.querySelector(".window-content, form")?.prepend(faixa);
}

/** Ficha do item: jogador não vê aprimoramentos nem efeitos de um item não identificado. */
export function aoRenderizarFichaItemOculta(app, html) {
  const item = app?.item ?? app?.document;
  if (!item?.getFlag?.(MODULO, FLAG_NAO_IDENTIFICADO)) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  if (!raiz?.querySelectorAll) return;
  faixaNaFicha(raiz, item);
  if (!ocultoParaMim(item)) return;
  for (const aba of ["enhancements", "effects", "hayd-itens"]) {
    raiz.querySelectorAll(`nav.sheet-tabs a.item[data-tab="${aba}"], .tab[data-tab="${aba}"]`).forEach((el) => el.remove());
  }
  // Campos de aprimoramento que ficam na aba Detalhes.
  raiz.querySelectorAll('[name^="system.upgrades."]').forEach((el) => el.closest(".form-group")?.remove());
  // Números que entregam o item: Defesa e penalidade (num anel, o bônus é o efeito), preço e livro de origem.
  raiz.querySelectorAll(".sheet-header ul.summary li").forEach((li) => {
    li.textContent = li.textContent.split("—")[0].trim();
  });
  raiz.querySelectorAll(".item-properties .properties-list").forEach((el) => el.remove());
  raiz.querySelectorAll('[name="system.preco"], [name="system.source"], [name^="system.armadura."]')
    .forEach((el) => el.closest(".form-group")?.remove());
}

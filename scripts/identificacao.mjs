/**
 * Itens não identificados.
 *
 * O Mestre usa "Tornar não identificado" no menu de contexto do item: o nome
 * vira um generico ("Arma não identificada", "Poção não identificada"...) e
 * a descrição vira a descrição para não identificados. O original fica
 * guardado na flag `naoIdentificado`, e os jogadores deixam de ver melhorias,
 * encantos, badges e efeitos do item. O item continua funcionando.
 *
 * Para identificar: o Mestre usa "Tornar identificado" (menu ou faixa na
 * ficha do item). Quem tem o item pode "Tentar identificar": escolhe a
 * perícia (Misticismo por padrão), rola, e o resultado vai para o chat. Só o
 * Mestre vê a CD da categoria (Tormenta20, p. 121: menor 20, médio 25, maior
 * 30) e o botão para identificar; nada se identifica sozinho.
 */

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
  await item.update({
    name: resposta.nome,
    "system.description.value": resposta.descricao,
    [`flags.${MODULO}.${FLAG_NAO_IDENTIFICADO}`]: {
      nome: item.name,
      descricao: item.system?.description?.value ?? "",
      categoria: resposta.categoria,
      cd: cdDaCategoria(resposta.categoria)
    }
  });
}

export async function identificar(item, { aviso = true } = {}) {
  const guardado = item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  if (!guardado) return;
  await item.update({
    name: guardado.nome,
    "system.description.value": guardado.descricao,
    [`flags.${MODULO}.-=${FLAG_NAO_IDENTIFICADO}`]: null
  });
  if (aviso) {
    await ChatMessage.create({
      content: `<p><i class="fa-solid fa-wand-sparkles"></i> <strong>${esc(guardado.nome)}</strong> foi identificado.</p>`,
      speaker: ChatMessage.getSpeaker({ actor: item.actor })
    });
  }
}

function totalDaRolagem(resultado) {
  if (typeof resultado?.total === "number") return resultado.total;
  const rolagem = resultado?.rolls?.find((r) => r.dice?.[0]?.faces === 20) ?? resultado?.rolls?.[0];
  return typeof rolagem?.total === "number" ? rolagem.total : null;
}

const FLAG_TENTATIVA = "tentativaIdentificar";

function rotuloDaPericia(chave) {
  const def = CONFIG.T20?.pericias?.[chave];
  return game.i18n.localize(def?.label ?? chave);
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
  const resultado = await ator.rollPericia(pericia, { event: new MouseEvent("click"), message: true });
  const total = totalDaRolagem(resultado);
  if (total === null) return;
  return ChatMessage.create({
    content: `<p><i class="fa-solid fa-magnifying-glass"></i> ${esc(ator.name)} tentou identificar ${esc(item.name)} com ${esc(rotuloDaPericia(pericia))}: ${total}.</p>`,
    speaker: ChatMessage.getSpeaker({ actor: ator }),
    flags: { [MODULO]: { [FLAG_TENTATIVA]: { itemUuid: item.uuid, total, pericia } } }
  });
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
  conteudo.replaceChildren(bloco);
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
  faixa.innerHTML = gm
    ? `<span><i class="fa-solid fa-eye-slash"></i> Não identificado para os jogadores (CD ${Number(item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO)?.cd) || 20})</span>
       <button type="button" data-acao="identificar"><i class="fa-solid fa-eye"></i> Tornar identificado</button>`
    : `<span><i class="fa-solid fa-eye-slash"></i> Item não identificado</span>
       <button type="button" data-acao="tentar"><i class="fa-solid fa-magnifying-glass"></i> Tentar identificar</button>`;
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

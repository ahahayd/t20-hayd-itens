/**
 * Itens não identificados.
 *
 * O Mestre usa "Tornar não identificado" no menu de contexto do item: o nome
 * vira um generico ("Arma não identificada", "Poção não identificada"...) e
 * a descrição vira a descrição para não identificados. O original fica
 * guardado na flag `naoIdentificado`, e os jogadores deixam de ver melhorias,
 * encantos, badges e efeitos do item. O item continua funcionando.
 *
 * Para identificar: o Mestre restaura na hora, ou quem tem o item rola
 * Misticismo (ou Religião, para itens divinos) contra a CD da categoria
 * (Tormenta20, p. 121: menor 20, médio 25, maior 30).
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

/** Quem tem o item rola Misticismo (ou Religião) contra a CD guardada. */
export async function tentarIdentificar(item, pericia = "mist") {
  const guardado = item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  const ator = item.actor;
  if (!guardado || !ator?.isOwner) return;
  const resultado = await ator.rollPericia(pericia, { event: new MouseEvent("click"), message: true });
  const total = totalDaRolagem(resultado);
  if (total === null) return;
  if (total >= guardado.cd) return identificar(item);
  return ChatMessage.create({
    content: `<p><i class="fa-solid fa-eye-slash"></i> ${esc(ator.name)} não conseguiu identificar ${esc(item.name)} (${total} contra CD ${guardado.cd}).</p>`,
    speaker: ChatMessage.getSpeaker({ actor: ator })
  });
}

const FISICOS = ["arma", "equipamento", "consumivel", "tesouro"];

/** Opções do menu de contexto do item na ficha. */
export function opcoesMenuIdentificacao(item, menuItems, itemDeMenu) {
  if (!FISICOS.includes(item?.type)) return;
  const marcado = !!item.getFlag(MODULO, FLAG_NAO_IDENTIFICADO);
  if (game.user.isGM) {
    menuItems.push(itemDeMenu(marcado
      ? { name: "Identificar", icon: '<i class="fa-solid fa-eye"></i>', callback: () => identificar(item) }
      : { name: "Tornar não identificado", icon: '<i class="fa-solid fa-eye-slash"></i>', callback: () => tornarNaoIdentificado(item) }));
  }
  if (marcado && item.actor?.isOwner) {
    menuItems.push(itemDeMenu({ name: "Tentar identificar (Misticismo)", icon: '<i class="fa-solid fa-hat-wizard"></i>', callback: () => tentarIdentificar(item, "mist") }));
    menuItems.push(itemDeMenu({ name: "Tentar identificar (Religião)", icon: '<i class="fa-solid fa-hands-praying"></i>', callback: () => tentarIdentificar(item, "reli") }));
  }
}

/** Ficha do item: jogador não vê aprimoramentos nem efeitos de um item não identificado. */
export function aoRenderizarFichaItemOculta(app, html) {
  const item = app?.item ?? app?.document;
  if (!ocultoParaMim(item)) return;
  const raiz = html instanceof HTMLElement ? html : html?.[0];
  if (!raiz?.querySelectorAll) return;
  for (const aba of ["enhancements", "effects", "hayd-itens"]) {
    raiz.querySelectorAll(`nav.sheet-tabs a.item[data-tab="${aba}"], .tab[data-tab="${aba}"]`).forEach((el) => el.remove());
  }
  // Campos de aprimoramento que ficam na aba Detalhes.
  raiz.querySelectorAll('[name^="system.upgrades."]').forEach((el) => el.closest(".form-group")?.remove());
}

/**
 * t20-hayd-itens | condicao-regras.mjs
 * Regras puras das condições de itens (sem Foundry), para os testes.
 *
 * Ameaças de Arton, p. 375: avariado impõe -5 nos testes com a arma ou
 * ferramenta e -5 na Defesa com a armadura ou escudo; avariado de novo, ou
 * sem PV, o item é destruído e não concede nada. Conserto: Tormenta20, p. 121
 * (1 hora de trabalho e um décimo do preço por tentativa).
 */

export const AVARIADO = "avariado";
export const DESTRUIDO = "destruido";
export const PENALIDADE = -5;
export const TIPOS_FISICOS = ["arma", "equipamento", "consumivel", "tesouro"];

const MODULO = "t20-hayd-itens";
const VALIDAS = [AVARIADO, DESTRUIDO];
const numero = v => Number(v) || 0;

/** Condição gravada no item: "avariado", "destruido" ou "". */
export function condicaoDe(item) {
  const c = item?.flags?.[MODULO]?.condicao;
  return VALIDAS.includes(c) ? c : "";
}

/** Condição depois de o item ser avariado: na segunda vez, é destruído. */
export function aoAvariar(atual) {
  return VALIDAS.includes(atual) ? DESTRUIDO : AVARIADO;
}

/**
 * Condição depois de uma mudança nos PV do item. O sistema cria itens com
 * 0 PV de 0 ou de 3 (campo nunca preenchido), então zero só destrói quando os
 * PV caíram até lá, ou quando quem gravou avisa que foi dano (`dano`).
 */
export function condicaoPorPV({ antes, depois, atual = "", dano = false }) {
  const max = numero(depois?.max);
  const era = numero(antes?.value);
  const ficou = numero(depois?.value);
  if (max > 0 && ficou <= 0 && (dano || era > 0)) return DESTRUIDO;
  if (ficou <= era) return atual;
  if (atual === DESTRUIDO) return "";
  if (atual === AVARIADO && era > 0 && max > 0 && ficou >= max) return "";
  return atual;
}

/** Um décimo do preço, em T$, arredondado ao cobre. */
export function custoDoConserto(preco) {
  return Math.round(Math.max(0, numero(preco)) * 10) / 100;
}

/** CD de Ofício para consertar: a mesma de fabricar (15 simples, 20 complexo). */
export function cdDoConserto(item) {
  const s = item?.system ?? {};
  if (item?.type === "arma") return s.proficiencia === "simples" ? 15 : 20;
  if (item?.type === "equipamento") return ["leve", "escudo"].includes(s.tipo) ? 15 : 20;
  return 15;
}

/** Ofício que fabrica (e conserta) o item: Tormenta20, p. 121. */
export function oficioDoConserto(item) {
  const tipo = item?.system?.tipo;
  if (item?.type === "arma" || tipo === "ammo" || ["leve", "pesada", "escudo"].includes(tipo)) return "arme";
  if (tipo === "traje") return "alfa";
  if (tipo === "alchemy") return "alqu";
  if (tipo === "food") return "cozi";
  return "arte";
}

/**
 * Moedas depois de pagar `custo` (em T$), ou null se não bastam. O ouro, a
 * prata e o cobre são redistribuídos; a platina só é trocada se faltar.
 */
export function debitar(dinheiro, custo) {
  const tl = numero(dinheiro?.tl);
  const semPlatina = Math.round(numero(dinheiro?.to) * 100 + numero(dinheiro?.tp) * 10 + numero(dinheiro?.tc));
  const preco = Math.round(Math.max(0, numero(custo)) * 10);
  if (semPlatina + tl * 1000 < preco) return null;
  let resto = semPlatina - preco;
  let platina = tl;
  if (resto < 0) {
    const trocadas = Math.ceil(-resto / 1000);
    platina -= trocadas;
    resto += trocadas * 1000;
  }
  return { tl: platina, to: Math.floor(resto / 100), tp: Math.floor((resto % 100) / 10), tc: resto % 10 };
}

/**
 * O item consertado pode voltar ao lugar em que estava? Não, se outro já
 * ocupa o corpo, o braço do escudo ou a mão dele (casas do sistema: 1.1 e
 * 2.1 são as mãos; 12.1, as duas).
 */
export function podeReequipar(item, slot, equipados) {
  const armadura = i => i.type === "equipamento" && ["leve", "pesada"].includes(i.system?.tipo);
  const escudo = i => i.type === "equipamento" && i.system?.tipo === "escudo";
  return !equipados.some(outro => {
    if (armadura(item) && armadura(outro)) return true;
    if (escudo(item) && escudo(outro)) return true;
    const s = numero(outro.system?.equipado2?.slot);
    if (!slot || !s) return false;
    const maos = v => Math.round((v % 1) * 10) === 1;
    return s === slot || (maos(s) && maos(slot) && (Math.floor(s) === 12 || Math.floor(slot) === 12));
  });
}

/**
 * Efeitos que a condição cria, no formato do v13. `alvo: "ator"` vai para a
 * ficha (passivo ou de perícia); "item" fica no item e vale ao usá-lo.
 * Destruído não tem efeito: o item é desequipado e não pode ser usado.
 */
export function efeitosDaCondicao(item, { pericia = "" } = {}) {
  if (condicaoDe(item) !== AVARIADO) return [];
  const tipo = item.system?.tipo;
  const montar = (alvo, change, uso, texto, extra = {}) => ({
    name: `Avariado: ${item.name}`,
    img: "icons/svg/ruins.svg",
    description: `<p>${texto}</p>`,
    changes: [{ key: change, value: String(PENALIDADE), mode: 2, priority: 0 }],
    disabled: false,
    transfer: false,
    ...extra,
    flags: {
      tormenta20: { onuse: !!uso, durationScene: false, ...(uso ? { [uso]: true } : {}), ...(extra.flags ?? {}) },
      [MODULO]: { alvo, efeitoDaCondicao: true }
    }
  });
  const ataque = () => montar("item", "ataque", "self", "-5 nos testes de ataque com este item.");

  if (item.type === "arma") return [ataque()];
  if (item.type !== "equipamento") return [];
  if (["leve", "pesada", "escudo"].includes(tipo)) {
    const defesa = montar("ator", "system.attributes.defesa.bonus", "", "-5 na Defesa.");
    // O efeito de ataque do escudo é copiado para a arma vinculada a ele.
    return tipo === "escudo" ? [defesa, ataque()] : [defesa];
  }
  if (tipo === "ferramenta") {
    // Sem saber a perícia da ferramenta, o jogador marca na janela do teste.
    return [montar("ator", "roll", "skill", "-5 nos testes com esta ferramenta.",
      { disabled: !pericia, flags: pericia ? { items: pericia } : {} })];
  }
  return [];
}

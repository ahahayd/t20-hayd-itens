/**
 * t20-hayd-itens | escudo-arma-regras.mjs
 * Regras puras do ataque com o escudo (sem Foundry), para os testes.
 *
 * Tormenta20, p. 152: o escudo pode ser usado como arma marcial (leve 1d4,
 * pesado 1d6, impacto, x2), mas o usuário perde o bônus dele na Defesa até
 * o próximo turno.
 */

/** Chaves do motor de rolagem que só fazem sentido num ataque. */
export const CHAVES_DE_ATAQUE = [
  "ataque", "dano", "passos", "criticoM", "criticoX",
  "danoCritico", "danoMultiplicavel", "ignoraRD"
];

export function ehEscudo(item) {
  return item?.type === "equipamento" && item?.system?.tipo === "escudo";
}

/** Escudo pesado pela Defesa base (2 ou mais); sem ela, pelo nome. */
export function escudoPesado(escudo) {
  const defesa = Number(escudo?.system?.armadura?.value) || 0;
  if (defesa) return defesa >= 2;
  return /pesad/i.test(escudo?.name ?? "");
}

export function nomeDaArma(nomeDoEscudo) {
  return `${nomeDoEscudo} (Arma)`;
}

/** Arma de escudo solta (vinda do compêndio), que pode ser adotada. */
export function pareceArmaDeEscudo(nome, nomeDoEscudo) {
  const n = String(nome ?? "").trim().toLowerCase();
  if (nomeDoEscudo && n === nomeDaArma(nomeDoEscudo).toLowerCase()) return true;
  return /^escudo (leve|pesado) \(arma\)$/.test(n);
}

/** Mudanças de um efeito, no formato do v13 (`changes`) ou do v14 (`system.changes`). */
export function mudancasDoEfeito(efeito) {
  return efeito?.changes ?? efeito?.system?.changes ?? [];
}

function deUso(efeito) {
  return !!(efeito?.flags?.tormenta20?.onuse ?? efeito?.system?.onuse);
}

/**
 * Efeito do escudo que vale ao atacar com ele (Espinhoso, Esmagador,
 * Balístico, homebrews): de uso, do próprio item, com alguma chave de ataque.
 * Ficam de fora os que valem para todos os ataques do usuário (já chegam à
 * arma pelo ator), os modelos oferecidos no chat e as cópias.
 */
export function efeitoDoAtaqueDoEscudo(efeito, modulo) {
  if (!deUso(efeito)) return false;
  const hayd = efeito.flags?.[modulo] ?? {};
  if (hayd.modelo || hayd.alvo === "ator" || hayd.copiaDoEscudo) return false;
  if (efeito.flags?.tormenta20?.attack) return false;
  return mudancasDoEfeito(efeito).some(c => CHAVES_DE_ATAQUE.includes(c?.key));
}

/** O efeito custa PM (então continua opcional na janela de uso)? */
export function efeitoTemCusto(efeito) {
  const custo = efeito?.flags?.tormenta20?.custo ?? efeito?.system?.abilityUse?.custo;
  return custo !== undefined && custo !== null && custo !== "";
}

/**
 * O "Escudo pesado (Arma)" do compêndio do sistema esquece a Força no dano
 * (o leve tem). Põe `@for` no dano corpo a corpo que não tiver.
 */
export function comForcaNoDano(rolls) {
  if (!Array.isArray(rolls)) return rolls;
  return rolls.map(rolagem => {
    if (rolagem?.type !== "dano" || !Array.isArray(rolagem.parts)) return rolagem;
    if (rolagem.parts.some(p => Array.isArray(p) && String(p[0]).includes("@for"))) return rolagem;
    const parts = rolagem.parts.map(p => (Array.isArray(p) ? [...p] : p));
    const vazia = parts.findIndex(p => Array.isArray(p) && !String(p[0] ?? "").trim());
    if (vazia >= 0) parts[vazia][0] = "@for";
    else parts.push(["@for", "", ""]);
    return { ...rolagem, parts };
  });
}

/** Estado de equipado comparável entre o escudo (booleano) e a arma (0/1/2). */
export function estadoEquipado(sistema) {
  return {
    equipado: !!sistema?.equipado,
    slot: Number(sistema?.equipado2?.slot) || 0
  };
}

export function mesmoEstado(a, b) {
  return a.equipado === b.equipado && a.slot === b.slot;
}

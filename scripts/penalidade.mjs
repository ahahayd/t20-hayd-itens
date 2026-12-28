/**
 * O campo da penalidade de armadura do Tormenta20 transforma todo efeito em
 * penalidade: o valor vira negativo, seja qual for o sinal. Ajustada, Sob Medida,
 * Mitral e Casco de Monstro pioravam a armadura em vez de melhorar.
 *
 * Aqui o efeito dos itens entra com o sinal dele: positivo reduz a penalidade,
 * até o que a peça tem; negativo aumenta (Reforçada).
 */

const MODULO = "t20-hayd-itens";
const CAMPO = "attributes.defesa.pda";
const numero = v => Number(v) || 0;

/** Quanto somar à penalidade (negativa) da ficha. */
export function ajusteDaPenalidade(valor, penalidadeDaPeca) {
  return Math.min(numero(valor), Math.abs(numero(penalidadeDaPeca)));
}

/** A peça que deu o efeito: v14, o efeito mora nela; v13, na ficha. */
function pecaDoEfeito(efeito) {
  const dono = efeito.parent;
  return dono?.documentName === "Item" ? dono : dono?.items?.get(efeito.flags?.[MODULO]?.itemId);
}

export function corrigirPenalidade(modelos) {
  for (const Modelo of Object.values(modelos ?? {})) {
    const campo = Modelo?.schema?.getField?.(CAMPO);
    if (!campo || Object.hasOwn(campo, "applyChange")) continue;
    const original = campo.applyChange;
    campo.applyChange = function (valor, modelo, mudanca, ...resto) {
      const peca = mudanca?.effect?.flags?.[MODULO]?.entradaId ? pecaDoEfeito(mudanca.effect) : null;
      if (!peca) return original.call(this, valor, modelo, mudanca, ...resto);
      return numero(valor) + ajusteDaPenalidade(mudanca.value, peca.system?.armadura?.penalidade);
    };
  }
}

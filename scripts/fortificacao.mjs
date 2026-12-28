/**
 * Fortificação dos encantos e do aço-rubi no campo do T20 Hayd GMTools.
 * O modo "Melhorar" do Foundry não faz nada quando a ficha ainda não tem o
 * campo gravado, então a regra "vale a maior" é aplicada aqui.
 */
export const CAMPO_FORTIFICACAO = "flags.t20-hayd-gmtools.fortificacao";

export function melhorarFortificacao(_ator, mudanca, atual, _valor, mudancas) {
  if (mudanca.key !== CAMPO_FORTIFICACAO) return;
  mudancas[mudanca.key] = Math.max(Number(atual) || 0, Number(mudanca.value) || 0);
}

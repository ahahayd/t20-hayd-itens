/**
 * t20-hayd-itens | encantos-mapa.mjs
 * Tokens do mapa para os encantos: onde estão, de quem são, em que andar.
 */

export const caixa = t => {
  const s = canvas.scene?.grid?.size || 100;
  return { x: t.x / s, y: t.y / s, w: t.width, h: t.height };
};

export const tokensDoMapa = () => canvas?.scene?.tokens?.contents ?? [];
export const tokenDoAtor = ator => ator?.token ?? ator?.getActiveTokens?.(false, true)[0] ?? null;

/** v14: numa cena com andares, quem está em outro não está perto. */
export function mesmoAndar(a, b) {
  if (!((a.parent?.levels?.size ?? 0) > 1)) return true;
  return (a._source?.level ?? null) === (b._source?.level ?? null);
}

export function porUuid(uuid) {
  try { return uuid ? fromUuidSync(uuid) : null; }
  catch { return null; }
}

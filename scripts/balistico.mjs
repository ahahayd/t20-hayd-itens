/**
 * t20-hayd-itens | balistico.mjs
 * Escudo Balístico: guarda duas balas. Marcar "Bala" na janela do ataque com o
 * escudo gasta uma; sem balas a linha some até recarregar (ação completa), pelo
 * clique direito no escudo ou pela aba. As balas saem do inventário.
 *
 * Estado: flags[MODULO].estado[entrada].balas no escudo (sem ele, cheio).
 */

import { MODULO, obterEntrada } from "./catalogo.mjs";
import { ehMunicao, dadosDoItem, definirEstado, registroAtivo } from "./efeitos.mjs";
import { armaDoEscudo, escudoDaArma, sincronizarEfeitos } from "./escudo-arma.mjs";
import { itemDeMenu } from "./versao.mjs";

const KEY = "balistico";
export const MAX_BALAS = 2;

/** { id, balas } do escudo, ou null sem a melhoria (ou com a automação desligada). */
export function cargaDoEscudo(escudo) {
  const reg = escudo && obterEntrada(KEY)?.especial === KEY ? registroAtivo(escudo, KEY)?.reg : null;
  if (!reg) return null;
  const balas = Number(dadosDoItem(escudo).estado[reg.id]?.balas ?? MAX_BALAS);
  return { id: reg.id, balas: Math.min(MAX_BALAS, Math.max(0, balas || 0)) };
}

async function definirBalas(escudo, id, balas) {
  await definirEstado(escudo, id, { balas }, { reconstruir: false });
  await sincronizarEfeitos(escudo);
  escudo.sheet?.rendered && escudo.sheet.render(false);
}

/** Depois do ataque: a linha "Bala" estava marcada? */
export async function gastarBala(arma, aplicados) {
  if (!aplicados.some(({ efeito }) => efeito.flags?.[MODULO]?.key === KEY)) return;
  const escudo = escudoDaArma(arma.actor?.items.get(arma.id) ?? arma);
  const carga = cargaDoEscudo(escudo);
  if (!carga?.balas) return;
  await definirBalas(escudo, carga.id, carga.balas - 1);
  if (carga.balas === 1) ui.notifications.info(`${escudo.name}: última bala gasta. Recarregar é uma ação completa.`);
}

const balasDoInventario = ator => ator.items.find(i => ehMunicao(i) && /^balas?\b/i.test(i.name) && Number(i.system.qtd) > 0);

export async function recarregarEscudo(escudo) {
  const carga = cargaDoEscudo(escudo);
  if (!carga || carga.balas >= MAX_BALAS) return;
  const pacote = balasDoInventario(escudo.actor);
  if (!pacote) {
    ui.notifications.warn("Não há balas no inventário para recarregar.");
    return;
  }
  const n = Math.min(MAX_BALAS - carga.balas, Number(pacote.system.qtd));
  await pacote.update({ "system.qtd": pacote.system.qtd - n });
  await definirBalas(escudo, carga.id, carga.balas + n);
  ui.notifications.info(`${escudo.name}: ${carga.balas + n} de ${MAX_BALAS} balas carregadas.`);
}

/** Clique direito no escudo ou no ataque com ele. */
export function opcoesMenu(item, menuItems) {
  const escudo = escudoDaArma(item) ?? (armaDoEscudo(item) ? item : null);
  const carga = cargaDoEscudo(escudo);
  if (!carga || carga.balas >= MAX_BALAS || !escudo.isOwner) return;
  menuItems.push(itemDeMenu({
    name: `Balístico: recarregar (${carga.balas}/${MAX_BALAS})`,
    icon: '<i class="fa-solid fa-gun"></i>',
    callback: () => recarregarEscudo(escudo)
  }));
}

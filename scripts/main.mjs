/**
 * t20-hayd-itens | main.mjs
 * Ponto de entrada: substitui a aba de aprimoramentos do sistema pela
 * aba do módulo, registra homebrews e liga as automações de uso.
 */

import { somarCdDaFicha, zerarBonusDeCdVazio } from "./cd-da-ficha.mjs";
import { corrigirPenalidade } from "./penalidade.mjs";
import { melhorarFortificacao } from "./fortificacao.mjs";
import { aoRenderizarFichaAtor as danoDosItens } from "./encantos-dano.mjs";
import './hayd-ui-base.mjs';
import { MODULO } from "./catalogo.mjs";
import * as catalogo from "./catalogo.mjs";
import * as efeitos from "./efeitos.mjs";
import * as automacoes from "./automacoes.mjs";
import { aoRenderizarFichaItem } from "./aba.mjs";
import { registrarHomebrew, abrirGerenciadorHomebrew, obterHomebrews } from "./homebrew.mjs";
import { registrarEditor, abrirEditor, obterOverrides } from "./editor.mjs";
import { opcoesMenuAcoes } from "./encantos-acao.mjs";
import { opcoesMenuContexto, carregarAlquimico, descarregarAlquimico, limparDosesTemporarias } from "./alquimica.mjs";
import { aoRenderizarMensagem } from "./chat.mjs";
import { opcoesMenuVeneno } from "./veneno.mjs";
import { opcoesMenu as opcoesMenuBalistico } from "./balistico.mjs";
import { registrarEnvoltorios } from "./rolagem.mjs";
import * as municao from "./municao.mjs";
import * as badges from "./badges.mjs";
import { ocultoParaMim, opcoesMenuIdentificacao, aoRenderizarFichaItemOculta, aoRenderizarMensagemIdentificacao } from "./identificacao.mjs";
import * as escudoArma from "./escudo-arma.mjs";
import * as condicao from "./condicao.mjs";
import * as encantosUso from "./encantos-uso.mjs";
import * as encantosFicha from "./encantos-ficha.mjs";
import * as encantosChat from "./encantos-chat.mjs";
import * as encantosJanela from "./encantos-janela.mjs";
import { itemDeMenu } from "./versao.mjs";
import { ehV14, aguardarMigracaoDoSistema, corrigirSupressaoDoSistema, protegerCondicoes } from "./versao.mjs";

Hooks.once("init", () => {
  console.log(`${MODULO} | Inicializando — Itens Superiores e Mágicos`);
  somarCdDaFicha(CONFIG.Item.dataModels);
  zerarBonusDeCdVazio(CONFIG.Item.dataModels);
  Hooks.on("applyActiveEffect", melhorarFortificacao);
  corrigirPenalidade(CONFIG.Actor.dataModels);

  registrarHomebrew();
  registrarEditor();
  municao.registrarConfiguracao();
  escudoArma.registrarConfiguracao();
  condicao.registrarConfiguracao();

  // Versão dos dados gravados no mundo (migração do v14, ver migrar()).
  game.settings.register(MODULO, "versaoDados", {
    scope: "world", config: false, type: Number, default: 1
  });
  // Encantos que ganharam mecânica: os itens que já os tinham são refeitos uma vez.
  game.settings.register(MODULO, "versaoEncantos", {
    scope: "world", config: false, type: Number, default: 0
  });

  game.settings.registerMenu(MODULO, "homebrewMenu", {
    name: "Homebrews de Melhorias e Encantos",
    label: "Gerenciar Homebrews",
    hint: "Crie melhorias, encantos e materiais especiais personalizados, disponíveis em todos os itens.",
    icon: "fa-solid fa-wand-magic-sparkles",
    type: class extends FormApplication {
      render() { abrirGerenciadorHomebrew(); return this; }
      async _updateObject() {}
    },
    restricted: true
  });

  foundry.applications.handlebars.loadTemplates([
    `modules/${MODULO}/templates/aba.hbs`,
    `modules/${MODULO}/templates/editor-lista.hbs`,
    `modules/${MODULO}/templates/editor-entrada.hbs`
  ]);
});

/* Depois do init do sistema: envolve rollDamage/displayCard do ItemT20. */
Hooks.once("setup", () => {
  // v14: contorno do cache de supressão do Tormenta20 1.6 (ver versao.mjs).
  if (ehV14()) {
    try { corrigirSupressaoDoSistema(); }
    catch (err) { console.error(`${MODULO} | Falha ao corrigir a supressão de efeitos`, err); }
  }
  protegerCondicoes(); // só tem efeito no Tormenta20 1.5
  try { registrarEnvoltorios(); }
  catch (err) { console.error(`${MODULO} | Falha ao ligar as automações de rolagem`, err); }
  try { automacoes.registrarEnvoltoriosDeAtor(); }
  catch (err) { console.error(`${MODULO} | Falha ao ligar as automações do ator`, err); }
});

Hooks.once("ready", () => {
  const api = {
    catalogo,
    efeitos,
    automacoes,
    badges: badges.BADGES,
    homebrews: obterHomebrews,
    overrides: obterOverrides,
    abrirGerenciadorHomebrew,
    abrirEditor,
    carregarAlquimico,
    descarregarAlquimico,
    recarregar: municao.recarregar,
    descarregar: municao.descarregar,
    condicoes: {
      doItem: condicao.condicaoDoItem,
      avariar: condicao.avariar,
      destruir: condicao.destruir,
      consertar: condicao.consertar
    },
    encantos: {
      alternar: encantosUso.alternarUso,
      defesaContra: encantosChat.defesaContra
    }
  };
  const mod = game.modules.get(MODULO);
  if (mod) mod.api = api;
  globalThis.t20HaydItens = api;
  console.log(`${MODULO} | Pronto. API em game.modules.get("${MODULO}").api`);

  limparDosesTemporarias().catch(err =>
    console.error(`${MODULO} | Falha ao limpar doses temporárias`, err));

  // Escudos que já estavam nas fichas ganham a arma vinculada (Mestre).
  escudoArma.criarArmasQueFaltam().catch(err =>
    console.error(`${MODULO} | Falha ao criar as armas dos escudos`, err));

  // v14: refaz os efeitos no formato do Tormenta20 1.6 (migrar(), abaixo).
  if (ehV14() && game.user === game.users.activeGM) {
    migrar().then(refazerEncantos).catch(err => console.error(`${MODULO} | Falha na migração`, err));
  } else {
    refazerEncantos().catch(err => console.error(`${MODULO} | Falha ao atualizar os encantos`, err));
  }

  // v13 — migração leve (GM): (1) marcador nativo do Lancinante; (2) preenche
  // origin nos efeitos do módulo criados antes desta versão — sem origin,
  // o motor de rolagem aplicava o aumento de passo na parte errada do dano;
  // (3) refaz o Geomântico que dava RD só contra impacto.
  if (!ehV14() && game.user === game.users.activeGM) {
    const corrigir = async (item) => {
      const f = item.flags[MODULO];
      const tarefas = [];

      if (f.encantos?.some(e => e.key === "lancinante" && !e.desativada)
        && !Object.values(item.system?.upgrades ?? {}).includes("lancinating")) {
        tarefas.push(efeitos.sincronizarLancinante(item));
      }

      // Geomântico antigo: dava RD só contra impacto (o certo é RD 10/impacto,
      // contra tudo exceto impacto). Refaz a entrada com a definição atual.
      const errado = c => c.key === "system.tracos.resistencias.impacto.bonus";
      const geomanticos = (f.encantos ?? []).filter(reg => reg.key === "geomantico"
        && ([...item.effects].some(e => e.flags?.[MODULO] && e.changes.some(errado))
          || [...(item.actor?.effects ?? [])].some(e => e.origin?.includes(item.id) && e.changes.some(errado))));

      const semOrigin = [...item.effects].filter(e => e.flags?.[MODULO] && !e.origin);
      if (semOrigin.length) {
        tarefas.push(item.updateEmbeddedDocuments("ActiveEffect",
          semOrigin.map(e => ({ _id: e.id, origin: item.uuid })), { render: false }));
      }

      if (tarefas.length) await Promise.all(tarefas);
      // Depois das demais: reconstruir apaga e recria efeitos que elas podem tocar
      for (const reg of geomanticos) await efeitos.reconstruirEntrada(item, "encantos", reg.id);
    };
    (async () => {
      // Seleciona os candidatos primeiro: em mundos grandes, criar uma
      // Promise por item só para descartá-lo custa mais que a migração.
      const candidatos = [];
      for (const item of game.items) if (item.flags?.[MODULO]) candidatos.push(item);
      for (const ator of game.actors) {
        for (const item of ator.items) if (item.flags?.[MODULO]) candidatos.push(item);
      }
      for (const item of candidatos) await corrigir(item).catch(() => {});
    })();
  }
});

/* ------------------------------------------------------------------ */
/* Migração para o v14                                                */
/* ------------------------------------------------------------------ */

/**
 * Versão dos dados gravados pelo módulo no mundo (só avança no v14).
 *   1 — Tormenta20 1.5 / Foundry v13
 *   2 — Tormenta20 1.6 / Foundry v14: efeitos refeitos no formato novo
 *   3 — efeitos de uso no padrão do 1.6 (título curto, descrição do efeito)
 *   4 — materiais descrevem só a variante do item (arma, armadura…)
 *   5 — sem o aviso "(substitui …)" na descrição dos efeitos
 *   6 — título pelo tipo (Melhoria/Encanto/Material Especial), nome na descrição
 *   7 — passivos e temporários: "Melhoria: Guarda", descrição só com o efeito
 *   8 — Lancinante vira um efeito na arma (system.identifier "lancinating")
 *   9 — a linha principal diz só o que ela faz; a parte ativa tem a sua
 */
const VERSAO_DADOS = 9;

/** Itens gerenciados do mundo: soltos, nas fichas e nos tokens não vinculados. */
function itensGerenciados() {
  const itens = [];
  const juntar = colecao => { for (const item of colecao ?? []) if (item.flags?.[MODULO]) itens.push(item); };
  juntar(game.items);
  for (const ator of game.actors) juntar(ator.items);
  for (const cena of game.scenes) {
    for (const token of cena.tokens) if (!token.actorLink && token.actor) juntar(token.actor.items);
  }
  return itens;
}

const VERSAO_ENCANTOS = 8;

async function refazerEncantos() {
  if (game.user !== game.users.activeGM || game.settings.get(MODULO, "versaoEncantos") >= VERSAO_ENCANTOS) return;
  await encantosFicha.refazerEncantos(itensGerenciados());
  await game.settings.set(MODULO, "versaoEncantos", VERSAO_ENCANTOS);
}

async function migrar() {
  const versao = game.settings.get(MODULO, "versaoDados");
  const candidatos = itensGerenciados();

  if (versao < VERSAO_DADOS && candidatos.length) {
    // A migração do sistema reescreve os efeitos do mundo; só depois dela.
    await aguardarMigracaoDoSistema();
    const aviso = ui.notifications.info(`T20 Hayd Itens: atualizando os efeitos de ${candidatos.length} item(ns) para o Tormenta20 1.6…`, { permanent: true });
    let falhas = 0;
    for (const item of candidatos) {
      try {
        await efeitos.reconstruirItem(item);
        await condicao.sincronizarCondicao(item);
      }
      catch (err) { falhas++; console.error(`${MODULO} | Falha ao migrar ${item.uuid}`, err); }
    }
    ui.notifications.remove?.(aviso);
    if (falhas) ui.notifications.warn(`T20 Hayd Itens: ${falhas} item(ns) não puderam ser atualizados — veja o console (F12).`);
    else ui.notifications.info("T20 Hayd Itens: efeitos atualizados.");
  }
  if (versao < VERSAO_DADOS) await game.settings.set(MODULO, "versaoDados", VERSAO_DADOS);

  // O Lancinante no v14 é um efeito na arma (refeito pela reconstrução
  // acima); a marca antiga em system.upgrades não é mais usada.
}

/* Homebrews e overrides do GM mudaram: derruba o catálogo memoizado (em
 * todos os clientes) para as listas voltarem a refletir as settings. */
Hooks.on("updateSetting", (setting) => {
  if (setting?.key?.startsWith(`${MODULO}.`)) catalogo.invalidarCatalogo();
});

/* Substitui a aba de aprimoramentos na ficha de item. */
Hooks.on("renderItemSheetT20", (app, html) => {
  aoRenderizarFichaItem(app, html).catch(err =>
    console.error(`${MODULO} | Falha ao renderizar a aba`, err));
});

/* Item não identificado: o jogador não vê aprimoramentos nem efeitos. */
Hooks.on("renderItemSheetT20", (app, html) => {
  try { aoRenderizarFichaItemOculta(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao esconder o item não identificado`, err); }
});

/* Avariado e destruído: faixa na ficha, penalidades e o que os PV do item mudam. */
Hooks.on("renderItemSheetT20", (app, html) => {
  try { condicao.aoRenderizarFichaItem(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao mostrar a condição do item`, err); }
});
Hooks.on("preUpdateItem", (item, mudou, options) => {
  try { condicao.aoPreAtualizarItem(item, mudou, options); }
  catch (err) { console.error(`${MODULO} | Falha ao conferir a condição do item`, err); }
});
Hooks.on("updateItem", (item, mudou, options, userId) => condicao.aoAtualizarItem(item, mudou, userId));
Hooks.on("createItem", (item, options, userId) => condicao.aoCriarItem(item, userId));
Hooks.on("renderChatMessageHTML", (mensagem, html) => {
  try { condicao.aoRenderizarMensagem(mensagem, html); }
  catch (err) { console.error(`${MODULO} | Falha no cartão do conserto`, err); }
});
Hooks.on("createActiveEffect", efeito => condicao.aoMudarEfeito(efeito));
Hooks.on("deleteActiveEffect", efeito => condicao.aoMudarEfeito(efeito));

/* Linha da munição embaixo das armas, na ficha do personagem. */
Hooks.on("renderActorSheet", (app, html) => {
  try { municao.aoRenderizarFichaAtor(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao mostrar a munição na ficha`, err); }
});

/* Dano próprio dos itens (Relampejante, Abissal…), na linha de baixo deles. */
Hooks.on("renderActorSheet", (app, html) => {
  try { danoDosItens(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao mostrar o dano dos itens na ficha`, err); }
});

/* Badges de material, melhorias e encantos nas listas da ficha do sistema e no chat. */
Hooks.on("renderActorSheet", (app, html) => {
  try { badges.aoRenderizarFichaAtor(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao mostrar os badges na ficha`, err); }
});
Hooks.on("updateItem", (item, mudou) => {
  try { badges.aoAtualizarItem(item, mudou); }
  catch (err) { console.error(`${MODULO} | Falha ao atualizar os badges da ficha`, err); }
});
Hooks.on("renderChatMessageHTML", (mensagem, html) => {
  try { badges.aoRenderizarMensagem(mensagem, html); }
  catch (err) { console.error(`${MODULO} | Falha ao mostrar os badges no chat`, err); }
});

/* Os efeitos da munição acompanham a munição e a arma. */
for (const gancho of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) {
  Hooks.on(gancho, (efeito, ...resto) => municao.aoMudarEfeito(efeito, resto.at(-1)));
}
Hooks.on("updateItem", (item, mudou, options, userId) => municao.aoAtualizarItem(item, userId));
Hooks.on("deleteItem", (item, options, userId) => municao.aoApagarItem(item, userId));

/* Menu de contexto (Injeção Alquímica, Injetora, Conjuradora, veneno) nas fichas. */
Hooks.on("tormenta20.getItemToggleContextOptions", (item, menuItems) => {
  // Item não identificado: o nome das opções entregaria os encantos ao jogador.
  const oculto = ocultoParaMim(item);
  try { if (!oculto) opcoesMenuContexto(item, menuItems); }
  catch (err) { console.error(`${MODULO} | Falha no menu de contexto`, err); }
  try { if (!oculto) opcoesMenuAcoes(item, menuItems); }
  catch (err) { console.error(`${MODULO} | Falha no menu dos encantos`, err); }
  try { opcoesMenuVeneno(item, menuItems); }
  catch (err) { console.error(`${MODULO} | Falha no menu de veneno`, err); }
  try { opcoesMenuIdentificacao(item, menuItems, itemDeMenu); }
  catch (err) { console.error(`${MODULO} | Falha no menu de identificação`, err); }
  try { if (!oculto) opcoesMenuBalistico(item, menuItems); }
  catch (err) { console.error(`${MODULO} | Falha no menu do escudo balístico`, err); }
  try { escudoArma.opcoesMenu(item, menuItems, itemDeMenu); }
  catch (err) { console.error(`${MODULO} | Falha no menu do escudo`, err); }
  try { condicao.opcoesMenu(item, menuItems, itemDeMenu); }
  catch (err) { console.error(`${MODULO} | Falha no menu da condição`, err); }
});

/* Ataque com o escudo: a arma vinculada acompanha o escudo. */
Hooks.on("createItem", (item, options, userId) => {
  try { escudoArma.aoCriarItem(item, options, userId); }
  catch (err) { console.error(`${MODULO} | Falha ao criar a arma do escudo`, err); }
});
Hooks.on("updateItem", (item, mudou, options, userId) => {
  try { escudoArma.aoAtualizarItem(item, mudou, options, userId); }
  catch (err) { console.error(`${MODULO} | Falha ao atualizar a arma do escudo`, err); }
});
Hooks.on("deleteItem", (item, options, userId) => {
  try { escudoArma.aoApagarItem(item, options, userId); }
  catch (err) { console.error(`${MODULO} | Falha ao apagar a arma do escudo`, err); }
});
Hooks.on("createActiveEffect", (efeito, options, userId) => escudoArma.aoMudarEfeito(efeito, userId, options));
Hooks.on("updateActiveEffect", (efeito, _mudou, options, userId) => escudoArma.aoMudarEfeito(efeito, userId, options));
Hooks.on("deleteActiveEffect", (efeito, options, userId) => escudoArma.aoMudarEfeito(efeito, userId, options));

/* Botões nos cartões do chat (ataque da arma e mensagens do módulo). */
Hooks.on("renderChatMessageHTML", (mensagem, html) => {
  try { aoRenderizarMensagem(mensagem, html); }
  catch (err) { console.error(`${MODULO} | Falha no cartão de chat`, err); }
});

/* Tentativa de identificar um item: o Mestre vê a CD e o botão para identificar. */
Hooks.on("renderChatMessageHTML", (mensagem, html) => {
  try { aoRenderizarMensagemIdentificacao(mensagem, html); }
  catch (err) { console.error(`${MODULO} | Falha no cartão de identificação`, err); }
});

/* Encantos: o que ligar, o que vale agora e o que acaba. */
const tentar = (texto, fn) => {
  const falhou = err => console.error(`${MODULO} | ${texto}`, err);
  try { fn()?.catch?.(falhou); }
  catch (err) { falhou(err); }
};
Hooks.on("createItem", (item, options, userId) => tentar("Falha nos encantos do item", () => encantosFicha.aoMudarItem(item, userId)));
Hooks.on("updateItem", (item, mudou, options, userId) => tentar("Falha nos encantos do item", () => encantosFicha.aoMudarItem(item, userId)));
Hooks.on("deleteItem", (item, options, userId) => tentar("Falha nos encantos do item", () => encantosFicha.aoMudarItem(item, userId, { apagado: true })));
Hooks.on("createActiveEffect", efeito => tentar("Falha ao oferecer nova resistência", () => encantosChat.aoCriarEfeito(efeito)));
Hooks.on("deleteActiveEffect", (efeito, options, userId) => tentar("Falha ao encerrar o encanto", () => encantosUso.aoApagarEfeito(efeito, userId)));
Hooks.on("updateCombat", (combate, mudou) => tentar("Falha na virada de turno dos encantos", () => encantosUso.aoAvancarTurno(combate, mudou)));
Hooks.on("deleteCombat", combate => tentar("Falha no fim do combate", () => encantosUso.aoEncerrarCombate(combate)));
Hooks.on("preUpdateActor", (ator, mudou, opcoes) => tentar("Falha ao anotar o dano", () => encantosChat.aoPreAtualizarAtor(ator, mudou, opcoes)));
Hooks.on("updateActor", (ator, mudou, opcoes) => tentar("Falha ao anotar o dano", () => encantosChat.aoAtualizarAtor(ator, opcoes)));
Hooks.on("preCreateChatMessage", (mensagem, dados, opcoes, userId) =>
  tentar("Falha ao marcar a mensagem", () => encantosChat.aoPreCriarMensagem(mensagem, userId, municao.municaoDaArma)));
Hooks.on("renderAbilityUseDialog", (app, html) =>
  tentar("Falha nas linhas da janela de uso", () => encantosJanela.aoRenderizarDialogoUso(app, html)));
Hooks.on("renderAbilityUseDialog", (app, html) =>
  tentar("Falha ao dispensar a penalidade de armadura", () => encantosJanela.dispensarPenalidade(app, html)));

/* Disparo da Conjuradora: a janela de uso abre já configurada. */
Hooks.on("renderAbilityUseDialog", (app, html) => {
  try { automacoes.aoRenderizarDialogoUso(app, html); }
  catch (err) { console.error(`${MODULO} | Falha ao preencher a janela de uso`, err); }
});

/* Dançarina: pergunta no início de cada turno se continua sustentada. */
Hooks.on("updateCombat", (combate, mudou) => {
  automacoes.aoAvancarTurno(combate, mudou).catch(err =>
    console.error(`${MODULO} | Falha no lembrete da Dançarina`, err));
});

/* Cuidadora: a RD 10 some ao sofrer o próximo dano. */
Hooks.on("preUpdateActor", (ator, mudou, opcoes) => {
  try { automacoes.aoPreAtualizarAtor(ator, mudou, opcoes); }
  catch (err) { console.error(`${MODULO} | Falha ao checar dano sofrido`, err); }
});
Hooks.on("updateActor", (ator, mudou, opcoes, userId) => {
  automacoes.aoAtualizarAtor(ator, mudou, opcoes, userId).catch(err =>
    console.error(`${MODULO} | Falha ao remover a RD da Cuidadora`, err));
});

/* Item gerenciado entra numa ficha: cria no ator os efeitos passivos,
 * de perícia, de magia e de poder das entradas do item (a transferência
 * nativa do sistema não cobre efeitos criados depois que o item já era
 * possuído) e escolhe os poderes/magias sugeridos. */
Hooks.on("createItem", (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!item.actor || !catalogo.itemElegivel(item)) return;
  const f = item.flags?.[MODULO];
  if (!f || (!f.melhorias?.length && !f.encantos?.length && !f.materiais?.length)) return;
  efeitos.sincronizarEfeitosAtor(item).catch(err =>
    console.error(`${MODULO} | Falha ao sincronizar efeitos com o ator`, err));
});

/* Item renomeado: efeitos com o nome da arma (Cantante, Discreto) acompanham. */
Hooks.on("updateItem", (item, mudou, options, userId) => {
  if (game.user.id !== userId || !("name" in mudou) || !item.flags?.[MODULO]) return;
  efeitos.atualizarNomesDinamicos(item).catch(err =>
    console.error(`${MODULO} | Falha ao renomear efeitos`, err));
});

/* Poder/magia renomeado: as entradas que o escolheram guardam o NOME, então
 * o vínculo se perderia. Só em `preUpdate` os dois nomes existem ao mesmo
 * tempo — o documento ainda tem o antigo e a mudança traz o novo. */
const nomesAntigos = new Map();

Hooks.on("preUpdateItem", (item, mudou, options, userId) => {
  if (game.user.id !== userId || !mudou?.name || mudou.name === item.name) return;
  if (!item.actor || !["poder", "magia"].includes(item.type)) return;
  nomesAntigos.set(item.uuid, item.name);
});

Hooks.on("updateItem", (item, mudou, options, userId) => {
  const antigo = nomesAntigos.get(item.uuid);
  if (antigo === undefined) return;
  nomesAntigos.delete(item.uuid);
  if (game.user.id !== userId || !item.actor) return;

  efeitos.renomearAlvos(item.actor, antigo, item.name).then(corrigidos => {
    if (!corrigidos.length) return;
    ui.notifications.info(`"${antigo}" virou "${item.name}": vínculo atualizado em ${corrigidos.join(", ")}.`);
  }).catch(err =>
    console.error(`${MODULO} | Falha ao atualizar os vínculos do item renomeado`, err));
});

/* Item sai da ficha: limpa os efeitos que ele originou no ator. */
Hooks.on("deleteItem", (item, options, userId) => {
  if (game.user.id !== userId) return;
  if (!item.parent || item.parent.documentName !== "Actor") return;
  if (item.flags?.[MODULO]?.doseTemporaria) return;
  efeitos.removerEfeitosAtorDoItem(item.parent, item.id).catch(err =>
    console.error(`${MODULO} | Falha ao limpar efeitos do ator`, err));
});

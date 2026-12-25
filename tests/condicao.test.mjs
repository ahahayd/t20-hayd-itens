import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVARIADO, DESTRUIDO, condicaoDe, aoAvariar, condicaoPorPV, custoDoConserto,
  cdDoConserto, oficioDoConserto, debitar, podeReequipar, efeitosDaCondicao
} from "../scripts/condicao-regras.mjs";
import { efeitoDoAtaqueDoEscudo } from "../scripts/escudo-arma-regras.mjs";

const M = "t20-hayd-itens";
const item = (type, system = {}, condicao = AVARIADO) => ({ name: "Peça", type, system, flags: { [M]: { condicao } } });
const pv = (value, max) => ({ value, max });

test("avariado duas vezes é destruído", () => {
  assert.equal(aoAvariar(""), AVARIADO);
  assert.equal(aoAvariar(AVARIADO), DESTRUIDO);
  assert.equal(condicaoDe({ flags: { [M]: { condicao: "outra" } } }), "");
});

test("PV que cai a 0 destrói; perder parte dos PV não avaria", () => {
  assert.equal(condicaoPorPV({ antes: pv(5, 5), depois: pv(0, 5) }), DESTRUIDO);
  assert.equal(condicaoPorPV({ antes: pv(5, 5), depois: pv(2, 5) }), "");
  assert.equal(condicaoPorPV({ antes: pv(5, 5), depois: pv(2, 5), atual: AVARIADO }), AVARIADO);
});

test("item sem PV preenchidos (0/0 ou 0/3) não nasce destruído", () => {
  assert.equal(condicaoPorPV({ antes: pv(0, 3), depois: pv(0, 3) }), "");
  assert.equal(condicaoPorPV({ antes: pv(0, 0), depois: pv(0, 10) }), "");
  assert.equal(condicaoPorPV({ antes: pv(5, 5), depois: pv(0, 0) }), "");
});

test("um golpe só pela manobra Quebrar destrói item que estava sem PV", () => {
  assert.equal(condicaoPorPV({ antes: pv(0, 0), depois: pv(0, 5), dano: true }), DESTRUIDO);
  assert.equal(condicaoPorPV({ antes: pv(0, 0), depois: pv(3, 5), dano: true }), "");
});

test("voltar os PV à mão tira a condição", () => {
  assert.equal(condicaoPorPV({ antes: pv(0, 5), depois: pv(1, 5), atual: DESTRUIDO }), "");
  assert.equal(condicaoPorPV({ antes: pv(2, 5), depois: pv(5, 5), atual: AVARIADO }), "");
  assert.equal(condicaoPorPV({ antes: pv(2, 5), depois: pv(3, 5), atual: AVARIADO }), AVARIADO);
  // Preencher os PV pela primeira vez não conserta nada.
  assert.equal(condicaoPorPV({ antes: pv(0, 0), depois: pv(5, 5), atual: AVARIADO }), AVARIADO);
});

test("arma avariada: -5 no ataque", () => {
  const [ef, ...resto] = efeitosDaCondicao(item("arma"));
  assert.equal(resto.length, 0);
  assert.deepEqual([ef.changes[0].key, ef.changes[0].value], ["ataque", "-5"]);
  assert.equal(ef.flags.tormenta20.self, true);
  assert.equal(ef.disabled, false);
});

test("armadura avariada: -5 na Defesa, sem efeito de uso", () => {
  for (const tipo of ["leve", "pesada"]) {
    const efs = efeitosDaCondicao(item("equipamento", { tipo }));
    assert.equal(efs.length, 1);
    assert.equal(efs[0].changes[0].key, "system.attributes.defesa.bonus");
    assert.equal(efs[0].flags.tormenta20.onuse, false);
  }
});

test("escudo avariado: -5 na Defesa e no ataque da arma vinculada", () => {
  const efs = efeitosDaCondicao(item("equipamento", { tipo: "escudo" }));
  assert.deepEqual(efs.map(e => e.changes[0].key), ["system.attributes.defesa.bonus", "ataque"]);
  assert.deepEqual(efs.map(e => efeitoDoAtaqueDoEscudo(e, M)), [false, true]);
});

test("ferramenta avariada: presa à perícia conhecida ou desmarcada", () => {
  const f = item("equipamento", { tipo: "ferramenta" });
  const [com] = efeitosDaCondicao(f, { pericia: "Ladinagem" });
  assert.equal(com.flags.tormenta20.items, "Ladinagem");
  assert.equal(com.disabled, false);
  const [sem] = efeitosDaCondicao(f);
  assert.equal(sem.flags.tormenta20.items, undefined);
  assert.equal(sem.disabled, true);
});

test("destruído ou inteiro não cria penalidade", () => {
  assert.equal(efeitosDaCondicao(item("arma", {}, DESTRUIDO)).length, 0);
  assert.equal(efeitosDaCondicao(item("arma", {}, "")).length, 0);
});

test("conserto: um décimo do preço e a CD de fabricar", () => {
  assert.equal(custoDoConserto(15), 1.5);
  assert.equal(custoDoConserto(0), 0);
  assert.equal(cdDoConserto(item("arma", { proficiencia: "simples" })), 15);
  assert.equal(cdDoConserto(item("arma", { proficiencia: "marcial" })), 20);
  assert.equal(cdDoConserto(item("equipamento", { tipo: "escudo" })), 15);
  assert.equal(cdDoConserto(item("equipamento", { tipo: "pesada" })), 20);
});

test("conserto: o Ofício de cada tipo de item", () => {
  const eq = tipo => oficioDoConserto(item("equipamento", { tipo }));
  assert.equal(oficioDoConserto(item("arma")), "arme");
  assert.deepEqual(["leve", "pesada", "escudo", "ferramenta", "esoterico", "traje"].map(eq),
    ["arme", "arme", "arme", "arte", "arte", "alfa"]);
});

test("pagamento dá troco e recusa quando falta", () => {
  assert.deepEqual(debitar({ tl: 0, to: 0, tp: 10, tc: 0 }, 1.5), { tl: 0, to: 0, tp: 8, tc: 5 });
  assert.deepEqual(debitar({ tl: 1, to: 0, tp: 5, tc: 0 }, 30), { tl: 0, to: 7, tp: 5, tc: 0 });
  assert.equal(debitar({ tl: 0, to: 0, tp: 1, tc: 4 }, 1.5), null);
});

test("ao voltar, não toma o lugar de quem já está equipado", () => {
  const arma = item("arma");
  const na = (slot, type = "arma", tipo) => ({ type, system: { tipo, equipado2: { slot } } });
  assert.equal(podeReequipar(arma, 1.1, []), true);
  assert.equal(podeReequipar(arma, 1.1, [na(2.1)]), true);
  assert.equal(podeReequipar(arma, 1.1, [na(1.1)]), false);
  assert.equal(podeReequipar(arma, 1.1, [na(12.1)]), false);
  assert.equal(podeReequipar(arma, 1.1, [na(1.2, "equipamento", "traje")]), true);
  assert.equal(podeReequipar(item("equipamento", { tipo: "leve" }), 0, [na(0, "equipamento", "pesada")]), false);
});

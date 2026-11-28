import { test } from "node:test";
import assert from "node:assert/strict";
import { cdDaCategoria, chaveDoNomeGenerico, ocultoParaMim } from "../scripts/identificacao.mjs";

test("nome genérico pelo tipo do item", () => {
  assert.equal(chaveDoNomeGenerico({ tipo: "arma", nome: "Espada Longa" }), "arma");
  assert.equal(chaveDoNomeGenerico({ tipo: "arma", nome: "Flechas" }), "municao");
  assert.equal(chaveDoNomeGenerico({ tipo: "equipamento", tipoEquip: "escudo" }), "escudo");
  assert.equal(chaveDoNomeGenerico({ tipo: "equipamento", tipoEquip: "pesada" }), "armadura");
  assert.equal(chaveDoNomeGenerico({ tipo: "equipamento", tipoEquip: "esoterico" }), "esoterico");
  assert.equal(chaveDoNomeGenerico({ tipo: "equipamento", tipoEquip: "acessorio" }), "acessorio");
  assert.equal(chaveDoNomeGenerico({ tipo: "consumivel", nome: "Poção de Cura" }), "pocao");
  assert.equal(chaveDoNomeGenerico({ tipo: "consumivel", nome: "Pergaminho de Luz" }), "pergaminho");
  assert.equal(chaveDoNomeGenerico({ tipo: "tesouro" }), "objeto");
});

test("CD de Misticismo pela categoria (Tormenta20, p. 121)", () => {
  assert.equal(cdDaCategoria("menor"), 20);
  assert.equal(cdDaCategoria("medio"), 25);
  assert.equal(cdDaCategoria("maior"), 30);
});

test("sem Foundry (testes), nada fica oculto; item sem a marca nunca fica", () => {
  assert.equal(ocultoParaMim({ flags: {} }), false);
  globalThis.game = { user: { isGM: false } };
  assert.equal(ocultoParaMim({ flags: { "t20-hayd-itens": { naoIdentificado: { nome: "x" } } } }), true);
  globalThis.game = { user: { isGM: true } };
  assert.equal(ocultoParaMim({ flags: { "t20-hayd-itens": { naoIdentificado: { nome: "x" } } } }), false);
  delete globalThis.game;
});

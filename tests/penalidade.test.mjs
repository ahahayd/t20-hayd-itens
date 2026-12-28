import test from "node:test";
import assert from "node:assert/strict";
import { ajusteDaPenalidade, corrigirPenalidade } from "../scripts/penalidade.mjs";

test("melhoria reduz a penalidade até o que a peça tem; Reforçada aumenta", () => {
  assert.equal(ajusteDaPenalidade("1", -2), 1);
  assert.equal(ajusteDaPenalidade("2", -1), 1);
  assert.equal(ajusteDaPenalidade("2", 0), 0);
  assert.equal(ajusteDaPenalidade("-1", -5), -1);
});

test("só os efeitos deste módulo mudam de sinal; os outros seguem o sistema", () => {
  const campo = Object.create({ applyChange: (valor, _m, c) => valor - Math.abs(Number(c.value)) });
  const modelos = { character: { schema: { getField: () => campo } } };
  corrigirPenalidade(modelos);
  corrigirPenalidade(modelos);
  const peca = { documentName: "Item", system: { armadura: { penalidade: -2 } } };
  const flags = { "t20-hayd-itens": { entradaId: "a", itemId: "i" } };
  assert.equal(campo.applyChange(0, null, { value: "1", effect: { flags, parent: peca } }), 1);
  const ator = { documentName: "Actor", items: new Map([["i", peca]]) };
  assert.equal(campo.applyChange(0, null, { value: "2", effect: { flags, parent: ator } }), 2);
  assert.equal(campo.applyChange(0, null, { value: "5", effect: { flags: {}, parent: ator } }), -5);
});

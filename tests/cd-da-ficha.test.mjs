import test from "node:test";
import assert from "node:assert/strict";
import { bonusDeCd, somarCdDaFicha, zerarBonusDeCdVazio } from "../scripts/cd-da-ficha.mjs";
import { CAMPO_FORTIFICACAO, melhorarFortificacao } from "../scripts/fortificacao.mjs";
import { mediaDosDados } from "../scripts/regras.mjs";

test("bônus de CD da ficha entra na CD das magias do personagem, uma vez só", () => {
  class Base { prepareFinalAttributes() { this.resistencia.cd = 17; } }
  class Magia extends Base {}
  class Poder extends Base {}
  somarCdDaFicha({ Magia, Poder });
  somarCdDaFicha({ Magia, Poder });
  const cd = (Modelo, type, valor, resistencia = { txt: "Vontade anula", atributo: "int" }) => {
    const m = Object.assign(new Modelo(), { resistencia, parent: { parent: { type, system: { attributes: { cd: valor, nivel: { value: 6 } } } } } });
    m.prepareFinalAttributes();
    return m.resistencia.cd;
  };
  assert.equal(cd(Magia, "character", 13), 17);
  assert.equal(cd(Magia, "character", 15), 19);
  assert.equal(cd(Poder, "character", 14), 18);
  assert.equal(cd(Magia, "npc", 15), 17);
  assert.equal(bonusDeCd({ attributes: { nivel: { value: 7 } } }), 0);
});

test("bônus de CD vazio vira zero, para os encantos somarem", () => {
  class Magia { prepareBaseData() {} }
  zerarBonusDeCdVazio({ Magia });
  const m = Object.assign(new Magia(), { resistencia: { bonus: null } });
  m.prepareBaseData();
  assert.equal(m.resistencia.bonus, 0);
});

test("fortificação: vale a maior, mesmo sem o campo gravado na ficha", () => {
  const vale = (atual, value) => { const m = {}; melhorarFortificacao(null, { key: CAMPO_FORTIFICACAO, value }, atual, value, m); return m[CAMPO_FORTIFICACAO]; };
  assert.deepEqual([vale(undefined, "25"), vale(25, "50"), vale(75, "50")], [25, 50, 75]);
});

test("Khalmyrita: média de todos os dados, com o total arredondado para baixo", () => {
  assert.deepEqual(mediaDosDados(["6d6"]), ["21"]);
  assert.deepEqual(mediaDosDados(["2d8+2"]), ["9+2"]);
  assert.deepEqual(mediaDosDados(["3d6", "1d10", "@int", "5"]), ["10", "6", "@int", "5"]);
  assert.deepEqual(mediaDosDados(["2d6+1d6"]), ["7+3"]);
});

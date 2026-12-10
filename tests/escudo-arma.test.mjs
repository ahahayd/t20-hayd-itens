import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ehEscudo, escudoPesado, nomeDaArma, pareceArmaDeEscudo, efeitoDoAtaqueDoEscudo,
  efeitoTemCusto, comForcaNoDano, estadoEquipado, mesmoEstado
} from "../scripts/escudo-arma-regras.mjs";

const M = "t20-hayd-itens";

test("só equipamento do tipo escudo é escudo", () => {
  assert.equal(ehEscudo({ type: "equipamento", system: { tipo: "escudo" } }), true);
  assert.equal(ehEscudo({ type: "equipamento", system: { tipo: "leve" } }), false);
  assert.equal(ehEscudo({ type: "arma", system: {} }), false);
});

test("escudo pesado pela Defesa base; sem ela, pelo nome", () => {
  assert.equal(escudoPesado({ name: "Escudo leve", system: { armadura: { value: 1 } } }), false);
  assert.equal(escudoPesado({ name: "Escudo pesado", system: { armadura: { value: 2 } } }), true);
  assert.equal(escudoPesado({ name: "Escudo não identificado", system: { armadura: { value: 2 } } }), true);
  assert.equal(escudoPesado({ name: "Escudo Pesado de Adamante", system: { armadura: { value: 0 } } }), true);
});

test("nome da arma e adoção de arma solta do compêndio", () => {
  assert.equal(nomeDaArma("Escudo leve"), "Escudo leve (Arma)");
  assert.equal(pareceArmaDeEscudo("Escudo pesado (Arma)", "Escudo do Leão"), true);
  assert.equal(pareceArmaDeEscudo("Escudo do Leão (Arma)", "Escudo do Leão"), true);
  assert.equal(pareceArmaDeEscudo("Espada longa", "Escudo leve"), false);
});

test("só efeitos de uso do próprio escudo com chave de ataque vão para a arma", () => {
  const esmagador = { flags: { tormenta20: { onuse: true, self: true }, [M]: { key: "esmagador" } },
    changes: [{ key: "ataque", value: "2" }, { key: "passos", value: "1" }] };
  const polida = { flags: { tormenta20: { onuse: true } }, changes: [{ key: "system.attributes.defesa.bonus", value: "5" }] };
  const passivo = { flags: { tormenta20: { onuse: false } }, changes: [{ key: "dano", value: "1" }] };
  const rider = { flags: { tormenta20: { onuse: true, attack: true }, [M]: { alvo: "ator" } }, changes: [{ key: "dano", value: "1d6[acido]" }] };
  const copia = { flags: { tormenta20: { onuse: true }, [M]: { copiaDoEscudo: "x" } }, changes: [{ key: "dano", value: "2" }] };
  const v14 = { flags: {}, system: { onuse: true, changes: [{ key: "dano", value: "2d6" }] } };
  assert.equal(efeitoDoAtaqueDoEscudo(esmagador, M), true);
  assert.equal(efeitoDoAtaqueDoEscudo(polida, M), false);
  assert.equal(efeitoDoAtaqueDoEscudo(passivo, M), false);
  assert.equal(efeitoDoAtaqueDoEscudo(rider, M), false);
  assert.equal(efeitoDoAtaqueDoEscudo(copia, M), false);
  assert.equal(efeitoDoAtaqueDoEscudo(v14, M), true);
});

test("custo em PM nos dois formatos", () => {
  assert.equal(efeitoTemCusto({ flags: { tormenta20: { custo: "2" } } }), true);
  assert.equal(efeitoTemCusto({ system: { abilityUse: { custo: 1 } } }), true);
  assert.equal(efeitoTemCusto({ system: { abilityUse: { custo: null } } }), false);
  assert.equal(efeitoTemCusto({ flags: {} }), false);
});

test("Força entra no dano do escudo pesado do compêndio (e não duplica)", () => {
  const pesado = [
    { type: "ataque", parts: [["1d20", "", ""], ["luta", "", ""]] },
    { type: "dano", parts: [["1d6", "impacto", ""], ["", "", ""]] }
  ];
  const corrigido = comForcaNoDano(pesado);
  assert.deepEqual(corrigido[1].parts, [["1d6", "impacto", ""], ["@for", "", ""]]);
  assert.deepEqual(pesado[1].parts[1], ["", "", ""], "não muda o original");
  assert.deepEqual(comForcaNoDano(corrigido)[1].parts, corrigido[1].parts);
  assert.deepEqual(comForcaNoDano([{ type: "dano", parts: [["1d4", "impacto", ""]] }])[0].parts,
    [["1d4", "impacto", ""], ["@for", "", ""]]);
});

test("equipado do escudo (booleano) e da arma (0/1/2) se comparam", () => {
  const escudo = estadoEquipado({ equipado: true, equipado2: { slot: 2.1 } });
  const arma = estadoEquipado({ equipado: 1, equipado2: { slot: 2.1 } });
  assert.equal(mesmoEstado(escudo, arma), true);
  assert.equal(mesmoEstado(escudo, estadoEquipado({ equipado: 0, equipado2: { slot: 0 } })), false);
});

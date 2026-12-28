import { test } from "node:test";
import assert from "node:assert/strict";
import * as R from "../scripts/encantos-regras.mjs";

globalThis.CONFIG = { T20: { pericias: {
  fort: { label: "Fortitude" }, refl: { label: "Reflexos" }, vont: { label: "Vontade" },
  luta: { label: "Luta" }, acro: { label: "Acrobacia" }, atle: { label: "Atletismo" }
} } };
globalThis.game = { release: { generation: 13 } };
const { ENCANTOS, MATERIAIS, MELHORIAS, MODULO, montarEfeitosAE, categoriasDoItem } = await import("../scripts/catalogo.mjs");

const ITENS = {
  armadura: { type: "equipamento", system: { tipo: "leve" } },
  escudo: { type: "equipamento", system: { tipo: "escudo" } },
  esoterico: { type: "equipamento", system: { tipo: "esoterico" } }
};
const efeitosDe = (key, item) => montarEfeitosAE(key, ENCANTOS[key], "id1",
  { name: "Peça", uuid: "Actor.a.Item.b", flags: {}, ...ITENS[item] });

/* ── Família 1: bônus de situação na janela de rolagem ── */

test("situação: os bônus nascem desmarcados e só nas perícias certas", () => {
  const casos = { escorregadio: [["Acrobacia"], ["Luta"]], ancorada: [["Atletismo"]],
    enraizada: [["Luta"], ["Fortitude", "Reflexos", "Vontade"]], resiliente: [["Fortitude", "Reflexos", "Vontade"]],
    purificador: [["Fortitude", "Reflexos", "Vontade"]] };
  for (const [key, pericias] of Object.entries(casos)) {
    const efeitos = efeitosDe(key, "armadura").filter(e => !e.flags.tormenta20.attack);
    assert.deepEqual(efeitos.map(e => e.flags.tormenta20.items.split(";")), pericias, key);
    for (const e of efeitos) {
      assert.equal(e.disabled, true, `${key} deve vir desmarcado`);
      assert.equal(e.flags.tormenta20.skill, true);
      assert.equal(e.flags[MODULO].alvo, "ator");
    }
  }
  assert.equal(efeitosDe("enraizada", "armadura").at(-1).flags.tormenta20.custo, "2");
  // Contra manobra, a opção também está no ataque corpo a corpo.
  for (const [key, valor] of [["enraizada", "5"], ["escorregadio", "10"]]) {
    const [noAtaque, ...resto] = efeitosDe(key, "armadura").filter(e => e.flags.tormenta20.attack);
    assert.ok(noAtaque && !resto.length && noAtaque.disabled, key);
    assert.deepEqual(noAtaque.changes.map(c => [c.key, c.value]), [["ataque", valor]]);
    assert.deepEqual(noAtaque.flags[MODULO].linha, { se: ["corpoACorpo"] });
  }
});

test("situação: a linha da magia só aparece onde serve", () => {
  const cura = R.resumoDaMagia({ tipo: "div", rolls: [{ type: "dano", parts: [["2d8+2", "curapv"]] }], resistencia: { txt: "" } });
  const raio = R.resumoDaMagia({ tipo: "arc", rolls: [{ type: "dano", parts: [["6d6", "fogo"]] }], resistencia: { txt: "Reflexos reduz à metade" } });
  const plantas = R.resumoDaMagia({ tipo: "div", rolls: [], resistencia: { txt: "Reflexos anula" } });
  const emergencial = ENCANTOS.emergencial.efeitos[0].linha;
  const inquisidor = ENCANTOS.inquisidor.efeitos[0].linha;
  const traicoeiro = ENCANTOS.traicoeiro.efeitos[0].linha;

  assert.deepEqual(R.linhaDaJanela(emergencial, raio), { aparece: false, marcada: false });
  assert.deepEqual(R.linhaDaJanela(emergencial, cura), { aparece: true, marcada: false });
  assert.deepEqual(R.linhaDaJanela(emergencial, { ...cura, reacaoDeCura: true }), { aparece: true, marcada: true });
  assert.equal(R.linhaDaJanela(inquisidor, plantas).marcada, true);
  assert.equal(R.linhaDaJanela(inquisidor, raio).aparece, false);
  assert.equal(R.linhaDaJanela(traicoeiro, { ...raio, aliadoEInimigo: true }).marcada, true);
  assert.equal(R.linhaDaJanela(traicoeiro, raio).marcada, false);
  assert.ok(R.magiaBenefica(cura));
  assert.ok(!R.magiaBenefica(raio));
  assert.ok(!R.magiaBenefica(plantas));
});

test("encantos de elemento se marcam só na magia do elemento", () => {
  const magia = (tipo, area = "") => R.resumoDaMagia({ tipo: "arc", area, rolls: [{ type: "dano", parts: [["6d6", tipo]] }], resistencia: {} });
  const inflamavel = { se: ["dano"], marcar: ["fogo"], exata: true };
  assert.deepEqual(R.linhaDaJanela(inflamavel, magia("fogo")), { aparece: true, marcada: true });
  assert.deepEqual(R.linhaDaJanela(inflamavel, magia("frio")), { aparece: true, marcada: false });
  assert.deepEqual(R.linhaDaJanela(inflamavel, magia("curapv")), { aparece: false, marcada: false });
  assert.equal(magia("fogo", "cone de 9m").coneOuLinha, true);
  assert.equal(magia("fogo", "Linha").coneOuLinha, true);
  assert.equal(magia("fogo", "esfera com 6m de raio").coneOuLinha, false);
});

test("resistência a X: opção nas três resistências, nunca bônus fixo", () => {
  const casos = { abascanto: "5", abencoado: "5", esmerico: "5", pristino: "5" };
  const tres = "Fortitude;Reflexos;Vontade";
  const confere = (efeitos, valor, nome) => {
    assert.ok(!efeitos.some(e => e.changes.some(c => c.key === "system.modificadores.pericias.resistencia")), nome);
    const [e, ...resto] = efeitos.filter(e => e.flags.tormenta20.skill);
    assert.ok(e && !resto.length, nome);
    assert.equal(e.flags.tormenta20.items, tres);
    assert.equal(e.disabled, true);
    assert.deepEqual([e.changes[0].key, e.changes[0].value], ["roll", valor]);
  };
  for (const [key, valor] of Object.entries(casos)) confere(efeitosDe(key, "armadura"), valor, key);
  const material = (key, variante, item) => montarEfeitosAE(key, { tipo: "material", ...MATERIAIS[key] }, "id1",
    { name: "Peça", uuid: "Actor.a.Item.b", flags: {}, ...ITENS[item] }, { variante });
  confere(material("madeira-tollon", "escudo", "escudo"), "2", "Tollon");
  confere(material("cristal-de-sol", "armaduraLeve", "armadura"), "kh", "Cristal de Sol");
});

test("CD de situação: opção nas magias e poderes, desmarcada; Imaculado só nos poderes dele", () => {
  const roupa = { name: "Peça", uuid: "Actor.a.Item.b", flags: {}, type: "equipamento", system: { tipo: "traje" } };
  for (const [key, def] of [["autoritario", ENCANTOS.autoritario], ["insinuante", ENCANTOS.insinuante], ["deslumbrante", MELHORIAS.deslumbrante]]) {
    const e = montarEfeitosAE(key, def, "id1", roupa).find(e => e.changes.some(c => c.key === "cd"));
    assert.ok(e.disabled && e.flags.tormenta20.spell && e.flags.tormenta20.power, key);
  }
  const imaculado = montarEfeitosAE("imaculado", ENCANTOS.imaculado, "id1", roupa).find(e => e.changes[0].key === "cd");
  assert.equal(imaculado.disabled, false);
  assert.equal(imaculado.flags.tormenta20.items, "Aparência Inofensiva;Presença Aristocrática");
});

/* ── Família 2: usos com PM e duração ── */

test("usos: cada encanto de ligar tem custo, duração e fim", () => {
  assert.deepEqual(Object.keys(R.USOS).sort(), 
    ["alado", "ancorada", "animado", "caustica", "esmerico", "etereo", "ilusorio", "incandescente", "polida", "relampejante"]);
  for (const [key, def] of Object.entries(R.USOS)) {
    const entrada = ENCANTOS[key] ?? MELHORIAS[key];
    assert.equal(entrada.especial, key);
    assert.equal(entrada.nome, def.nome);
    assert.ok(def.custo > 0 || key === "polida");
  }
  assert.ok(R.USOS.alado.sustentada && R.USOS.ancorada.sustentada && R.USOS.animado.cena && R.USOS.etereo.umaPorCena);
});

test("usos: o limite por rodada e por cena", () => {
  const combate = { id: "c1", round: 2 };
  assert.equal(R.chaveDaRodada(combate), "c1:2");
  assert.equal(R.chaveDaRodada(null), "");
  assert.equal(R.chaveDaCena(combate, "m1"), "combate:c1");
  assert.equal(R.chaveDaCena({ id: "c1", round: 0 }, "m1"), "mapa:m1");
  assert.ok(R.jaUsado("c1:2", "c1:2"));
  assert.ok(!R.jaUsado("c1:1", "c1:2"));
  assert.ok(!R.jaUsado("", ""), "fora de combate não há limite por rodada");
});

/* ── Família 3: magia lançada pelo item ── */

test("magias: entram com o item equipado, sem repetir a que já se conhece", () => {
  const emUso = [{ itemId: "aaaaaaaaaaaaaaaa", key: "reanimador" }, { itemId: "bbbbbbbbbbbbbbbb", key: "luminescente" }];
  const plano = R.planoDeMagias(emUso, [{ type: "magia", name: "Luz" }], []);
  assert.deepEqual(plano.criar.map(c => [c.magia, c.atributo]), [["Curar Ferimentos", "sab"]]);
  const id = plano.criar[0].id;
  assert.match(id, /^[A-Za-z0-9]{16}$/);
  assert.equal(id, R.idDaMagia("aaaaaaaaaaaaaaaa", "reanimador"));
  // Já está na ficha: nada muda. Desequipou: sai.
  assert.deepEqual(R.planoDeMagias(emUso.slice(0, 1), [], [{ id }]), { criar: [], apagar: [] });
  assert.deepEqual(R.planoDeMagias([], [], [{ id }]), { criar: [], apagar: [id] });
  // Dois itens com o mesmo encanto: uma magia só.
  assert.equal(R.planoDeMagias([...emUso, { itemId: "cccccccccccccccc", key: "reanimador" }], [], []).criar.length, 2);
});

test("magias: quem já conhece paga 1 PM a menos", () => {
  assert.ok(R.conhece([{ type: "poder", name: "Devoto Fiel (Khalmyr)" }], R.CONHECE.inquisidor));
  assert.ok(!R.conhece([{ type: "magia", name: "Luz do Dia" }], R.CONHECE.luminescente));
  for (const key of ["arboreo", "reanimador", "luminescente"]) {
    const [desconto] = ENCANTOS[key].efeitos.filter(e => e.seConhece);
    assert.equal(desconto.custo, "-1");
    assert.deepEqual(desconto.itensFixos, [R.MAGIAS[key].magia]);
  }
  const [luz] = efeitosDe("luminescente", "escudo");
  assert.equal(luz.flags.tormenta20.items, "Luz");
  assert.equal(luz.disabled, false);
});

/* ── Família 4: ao acertar, ao vencer a resistência e reações ── */

test("depois da rolagem: custos, metade e PV temporários", () => {
  assert.equal(R.custoVeloz(false), 2);
  assert.equal(R.custoVeloz(true), 1);
  assert.equal(R.maiorTemporario(4, 10), 10);
  assert.equal(R.maiorTemporario(15, 10), 15);
  assert.equal(R.custoContraMagia("refletor", { custo: 6, circulo: 3 }), 6);
  assert.equal(R.custoContraMagia("reflexiva", { custo: 6, circulo: 3 }), 3);
  assert.equal(R.custoContraMagia("anulador", { custo: 6, circulo: 3 }), 9);
});

test("reações: distância, adjacência e o ataque contra a nova Defesa", () => {
  const a = { x: 0, y: 0, w: 1, h: 1 };
  assert.ok(R.adjacentes(a, { x: 1, y: 1, w: 1, h: 1 }));
  assert.ok(R.adjacentes({ x: 0, y: 0, w: 2, h: 2 }, { x: 2, y: 0, w: 1, h: 1 }));
  assert.ok(!R.adjacentes(a, { x: 2, y: 0, w: 1, h: 1 }));
  assert.ok(R.emAlcanceCurto(a, { x: 6, y: 0, w: 1, h: 1 }));
  assert.ok(!R.emAlcanceCurto(a, { x: 7, y: 0, w: 1, h: 1 }));
  assert.ok(R.ataqueADistancia("disparo", 0));
  assert.ok(!R.ataqueADistancia("corpo-a-corpo", 1));
  assert.ok(R.ataqueADistancia("corpo-a-corpo-arremesso", 4));
  assert.ok(R.acerta({ total: 22, defesa: 22 }));
  assert.ok(!R.acerta({ total: 40, natural: 1, defesa: 10 }));
  assert.ok(R.acerta({ total: 5, natural: 20, defesa: 30 }));
});

test("Égide: devolve só o dano que entrou depois do ataque", () => {
  const danos = [{ depoisDe: 10, pv: 5 }, { depoisDe: 20, pv: 8, temp: 2 }];
  assert.deepEqual(R.danoDepoisDe(danos, 20), { pv: 8, temp: 2 });
  assert.deepEqual(R.danoDepoisDe(undefined, 20), { pv: 0, temp: 0 });
});

test("condições: quem dá direito a repetir a resistência", () => {
  assert.equal(R.condicaoCoberta("resiliente", new Set(["paralisado"])), "paralisado");
  assert.equal(R.condicaoCoberta("resiliente", new Set(["abalado"])), "");
  assert.equal(R.condicaoCoberta("purificador", new Set(["abalado"])), "abalado");
});

/* ── Família 5: valem sozinhos ── */

test("alcance: Arremesso e Caçadora seguem a arma", () => {
  const espada = R.efeitosDeAlcance("arremesso", { proposito: "corpo-a-corpo", alcance: "none" });
  assert.deepEqual(espada[0].changes.map(c => c.value), ["pont", "short"]);
  assert.equal(espada[0].opcional, true);
  assert.equal(R.efeitosDeAlcance("arremesso", { proposito: "corpo-a-corpo-arremesso", alcance: "short" })[0].changes[0].value, "medium");
  assert.equal(R.efeitosDeAlcance("cacadora", { proposito: "disparo", alcance: "medium" })[0].changes[0].value, "long");
  assert.deepEqual(R.efeitosDeAlcance("cacadora", { proposito: "corpo-a-corpo", alcance: "none" }), []);
  assert.deepEqual(R.efeitosDeAlcance("cacadora", { proposito: "disparo", alcance: "long" }), []);
});

test("Compacto guarda e devolve os espaços", () => {
  assert.deepEqual(R.espacosDoCompacto({ ligado: true, espacos: 2 }), { espacos: 0, original: 2 });
  assert.equal(R.espacosDoCompacto({ ligado: true, espacos: 0, original: 2 }), null);
  assert.deepEqual(R.espacosDoCompacto({ ligado: false, espacos: 0, original: 2 }), { espacos: 2, original: null });
  assert.equal(R.espacosDoCompacto({ ligado: false, espacos: 1 }), null);
});

test("Acrobático e Sombrio dispensam a penalidade só na perícia deles", () => {
  assert.deepEqual(R.IGNORA_PENALIDADE, { acro: "acrobatico", furt: "sombrio" });
  for (const key of Object.values(R.IGNORA_PENALIDADE)) assert.equal(ENCANTOS[key].especial, key);
});

/* ── O catálogo inteiro ── */

test("nenhum desses encantos ficou só no texto", () => {
  const chaves = ["arremesso", "cacadora", "veloz", "brumosa", "alado", "animado", "escorregadio", "fantasmagorico",
    "ilusorio", "refletor", "zeloso", "ancorada", "arboreo", "egide", "enraizada", "etereo", "luminescente", "purificador",
    "reanimador", "resiliente", "abafador", "caridoso", "embusteiro", "emergencial", "encadeado", "incriminador",
    "inquisidor", "retaliador", "sanguessuga", "traicoeiro", "compacto"];
  for (const k of chaves) assert.ok(ENCANTOS[k].especial === k || ENCANTOS[k].efeitos.length, k);
  for (const k of ["aconchegante", "ligeira", "ligeiro", "prontidao", "imperioso", "insistente", "fortificado"]) assert.ok(ENCANTOS[k].nota, k);
});

test("v14: preso a um nome, o efeito não vale para o tipo inteiro", async () => {
  globalThis.foundry = { utils: { deepClone: structuredClone } };
  globalThis.document = { createElement: () => ({ content: { childNodes: [] } }) };
  const { efeitoV14 } = await import("../scripts/versao.mjs");
  const uso = flags => efeitoV14({ changes: [], flags: { tormenta20: { onuse: true, ...flags } } }).system.abilityUse;
  assert.deepEqual(uso({ spell: true, items: "Luz" }).types, []);
  assert.deepEqual(uso({ spell: true }).types, ["spell"]);
  assert.deepEqual(uso({ skill: true, items: "Luta" }).types, ["skill"]);
});

test("v14: cada linha da janela diz só o que ela faz", async () => {
  const antes = globalThis.game;
  globalThis.game = { release: { generation: 14 } };
  globalThis.CONFIG = { T20: { pericias: { ladi: { label: "Ladinagem" } } } };
  const { montarEfeitosAE, MELHORIAS } = await import("../scripts/catalogo.mjs");
  const arma = { type: "arma", name: "Adaga", uuid: "Item.a", system: {} };
  const texto = (key, def) => montarEfeitosAE(key, { tipo: "encanto", ...def }, "e1", arma)
    .map(e => e.description.replace(/<[^>]+>/g, ""));
  const eletrica = texto("eletrica", ENCANTOS.eletrica);
  assert.equal(eletrica[0], "Elétrica: +1d6 de eletricidade.");
  assert.match(eletrica[1], /^Elétrica — Raio secundário: /);
  // Entrada de um efeito só continua com o benefício inteiro.
  assert.match(texto("anticriatura", ENCANTOS.anticriatura)[0], /^Anticriatura/);
  assert.equal(texto("discreto", MELHORIAS.discreto)[0], "Discreto — Ocultar arma: +5 em Ladinagem para ocultar Adaga.");
  globalThis.game = antes;
});

/* ── Armaduras e escudos: ações da peça ── */

test("botão direito: quem se ativa por ele não ocupa a janela de uso nem a de ataque", () => {
  for (const [key, def] of Object.entries(R.ACOES)) {
    assert.equal(ENCANTOS[key].especial, key);
    assert.ok(def.custo > 0 && def.opcoes.length && def.icone, key);
    assert.ok(!efeitosDe(key, "armadura").some(e => e.flags.tormenta20.custo), `${key} sai pelo menu`);
    if (def.modelo) assert.ok(efeitosDe(key, "armadura").some(e => e.flags[MODULO].modelo === def.modelo), key);
    else if (!def.pvTemp && !def.dano && !def.remove && !def.feito) {
      const [acao, ...resto] = montarEfeitosAE(key, ENCANTOS[key], "id1", { name: "Peça", uuid: "Actor.a.Item.b", flags: {}, ...ITENS.armadura }, { acoes: true });
      assert.ok(acao && !resto.length, key);
      assert.equal(acao.flags.tormenta20.custo, String(def.custo), `${key}: custo do menu e do cartão`);
    }
  }
  assert.deepEqual(R.rotulosDaAcao("abissal"), ["2d6 de ácido (1 PM)", "2d6 de fogo (1 PM)"]);
  assert.deepEqual(R.rotulosDaAcao("anulador"), ["anular a magia (3 PM por círculo)"]);
  assert.ok(Object.values(R.ACOES).every(d => !d.pergunta === !d.preco), "custo perguntado precisa do texto no menu");
  for (const key of Object.keys(R.USOS).filter(k => ENCANTOS[k])) {
    assert.equal(ENCANTOS[key].especial, key);
    assert.ok(!efeitosDe(key, "armadura").some(e => e.flags.tormenta20.custo), `${key} se liga pelo botão, não pela janela`);
  }
});

test("CD do encanto: metade do nível mais o melhor atributo; na ameaça, a dela", () => {
  const atributos = { for: { value: 4 }, des: { value: 2 }, car: { value: -1 } };
  assert.equal(R.cdDoEncanto({ tipo: "character", nivel: 7, atributos }, ["for", "des"]), 17);
  assert.equal(R.cdDoEncanto({ tipo: "character", nivel: 7, atributos }, ["car"]), 12);
  assert.equal(R.cdDoEncanto({ tipo: "npc", cd: 24, atributos }, ["car"]), 24);
});

test("dano próprio: o ajuste do item vale por cima do padrão", () => {
  assert.deepEqual(R.danosCom("relampejante"), [{ formula: "2d6", tipo: "eletricidade" }]);
  assert.deepEqual(R.danosCom("abissal", [{ formula: "3d6", tipo: "frio" }]), [{ formula: "3d6", tipo: "frio" }, { formula: "2d6", tipo: "fogo" }]);
  assert.deepEqual(R.danosCom("abissal", []).map(d => d.tipo), ["acido", "fogo"]);
});

test("Nímbico: 1 PM por resultado par", () => {
  const dado = (...ns) => ({ results: ns.map(result => ({ result, active: true })) });
  assert.equal(R.dadosPares({ dice: [dado(1, 2, 4), dado(10, 7)] }), 3);
  assert.equal(R.dadosPares({ dice: [] }), 0);
});

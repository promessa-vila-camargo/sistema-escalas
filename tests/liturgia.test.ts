/**
 * Testes das regras da Ordem Litúrgica. Rodar com: npm test
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cabecalhoCulto,
  errosParaFinalizar,
  itensOracoes,
  nomesAlterados,
  nomesEfetivos,
  normalizarDados,
  secoesOrdem,
  textoWhatsapp,
  ORDEM_VAZIA,
  type DadosOrdem,
  type NomesEscala,
} from "../src/lib/liturgia";

// Dezembro/2026: sábado 12, domingo 13, quarta 16
const SAB = "2026-12-12";
const DOM = "2026-12-13";
const QUA = "2026-12-16";

const nomes: NomesEscala = { diretor: "ANA", palavraPastoral: "PR. JOSÉ", pregador: "PR. PAULO" };
const completo: DadosOrdem = {
  diretorNome: "",
  palavraPastoralNome: "",
  pregadorNome: "",
  aberturaTipo: "AMBOS",
  aberturaObs: "Grandioso és Tu",
  temApresentacoes: true,
  apresentacoes: ["Teatro das crianças", "Testemunho"],
  louvores: ["Louvor A", "Louvor B", "Louvor C", "Louvor D"],
  tema: "Fé que vence",
  citacao: "Hebreus 11:1-6",
  oracoesObs: "",
};

test("cabeçalho identifica dia da semana e data", () => {
  assert.equal(cabecalhoCulto(SAB), "CULTO DE SÁBADO – 12/12");
  assert.equal(cabecalhoCulto(DOM), "CULTO DE DOMINGO – 13/12");
  assert.equal(cabecalhoCulto(QUA), "CULTO DE QUARTA-FEIRA – 16/12");
});

test("orações finais: domingo inclui orações pelos propósitos", () => {
  assert.deepEqual(itensOracoes(SAB), ["Orações finais"]);
  assert.deepEqual(itensOracoes(DOM), ["Orações finais", "Orações pelos propósitos"]);
});

test("ordem completa pode finalizar; vazia lista o que falta", () => {
  assert.deepEqual(errosParaFinalizar(SAB, completo, nomes), []);
  const erros = errosParaFinalizar(SAB, normalizarDados(ORDEM_VAZIA), { diretor: "", palavraPastoral: "", pregador: "" });
  assert.ok(erros.length >= 6);
  assert.ok(erros.some((e) => e.includes("abertura")));
  assert.ok(erros.some((e) => e.includes("preletor")));
});

test("louvor sem nome e apresentação sem descrição impedem finalizar", () => {
  const d = { ...completo, louvores: ["A", ""], apresentacoes: [""] };
  const erros = errosParaFinalizar(SAB, d, nomes);
  assert.ok(erros.some((e) => e.includes("louvores")));
  assert.ok(erros.some((e) => e.includes("apresentação")));
});

test("quarta-feira não exige nem mostra palavra pastoral", () => {
  const n = { ...nomes, palavraPastoral: "" };
  assert.deepEqual(errosParaFinalizar(QUA, completo, n), []);
  assert.ok(!secoesOrdem(QUA, completo, n).some((s) => s.titulo === "PALAVRA PASTORAL"));
});

test("'Não' em apresentações apaga a lista e some com a seção", () => {
  const d = normalizarDados({ ...completo, temApresentacoes: false });
  assert.deepEqual(d.apresentacoes, []);
  assert.ok(!secoesOrdem(SAB, d, nomes).some((s) => s.titulo === "APRESENTAÇÕES ESPECIAIS"));
});

test("seções saem na ordem do culto, com louvores numerados", () => {
  const secoes = secoesOrdem(DOM, completo, nomes);
  assert.deepEqual(
    secoes.map((s) => s.titulo),
    ["ABERTURA", "PALAVRA PASTORAL", "APRESENTAÇÕES ESPECIAIS", "LOUVORES", "MENSAGEM", "ORAÇÕES FINAIS", "ENCERRAMENTO"]
  );
  const louvores = secoes.find((s) => s.titulo === "LOUVORES")!;
  assert.equal(louvores.linhas[3].rotulo, "LOUVOR 04");
});

test("texto do WhatsApp tem negrito, cabeçalho e nomes da escala", () => {
  const t = textoWhatsapp(DOM, completo, nomes);
  assert.ok(t.includes("*CULTO DE DOMINGO – 13/12*"));
  assert.ok(t.includes("*DIREÇÃO:* ANA"));
  assert.ok(t.includes("🎤 *PRELETOR:* PR. PAULO"));
  assert.ok(t.includes("🎤 *DIREÇÃO:* ANA"));
  assert.ok(t.includes("🎤 PR. JOSÉ"));
  assert.ok(t.includes("🎵 *LOUVOR 01:* LOUVOR A"));
  assert.ok(t.includes("ORAÇÕES PELOS PROPÓSITOS"));
  assert.ok(t.includes("BÊNÇÃO APOSTÓLICA"));
});

test("aviso de escala alterada só vale pra ordem finalizada", () => {
  const ordem = { status: "FINALIZADA" as const, nomesFinalizados: nomes };
  assert.deepEqual(nomesAlterados(ordem, nomes), []);
  const mudou = nomesAlterados(ordem, { ...nomes, pregador: "PR. MARCOS" });
  assert.equal(mudou.length, 1);
  assert.equal(mudou[0].agora, "PR. MARCOS");
  assert.deepEqual(nomesAlterados({ status: "RASCUNHO", nomesFinalizados: nomes }, { ...nomes, pregador: "X" }), []);
});

test("normalização limita listas e descarta tipo de abertura inválido", () => {
  const d = normalizarDados({ aberturaTipo: "OUTRO" as never, louvores: Array(50).fill("x") });
  assert.equal(d.aberturaTipo, null);
  assert.equal(d.louvores.length, 20);
});

test("nome digitado na ordem vale mais que o da escala; vazio volta pro da escala", () => {
  const d = normalizarDados({ ...completo, pregadorNome: " pr. marcos " });
  assert.equal(d.pregadorNome, "PR. MARCOS");
  const n = nomesEfetivos(d, nomes);
  assert.equal(n.pregador, "PR. MARCOS");
  assert.equal(n.diretor, "ANA");
  assert.ok(textoWhatsapp(DOM, d, n).includes("PR. MARCOS"));
});

test("tudo o que é digitado vira CAIXA ALTA, inclusive no texto final", () => {
  const d = normalizarDados({ ...completo, tema: "fé que vence", louvores: ["grandioso és tu"], aberturaObs: "música: vivo" });
  assert.equal(d.tema, "FÉ QUE VENCE");
  assert.deepEqual(d.louvores, ["GRANDIOSO ÉS TU"]);
  assert.equal(d.aberturaObs, "MÚSICA: VIVO");
  const t = textoWhatsapp(DOM, d, nomes);
  assert.equal(t, t.toLocaleUpperCase("pt-BR"));
});

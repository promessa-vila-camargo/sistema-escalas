"use server";

import { revalidatePath } from "next/cache";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { verifySession } from "@/lib/auth/dal";
import { diaSemanaDe } from "@/lib/datas";
import {
  errosParaFinalizar,
  nomesEfetivos,
  normalizarDados,
  FUNCAO_DIRETOR,
  FUNCAO_PALAVRA_PASTORAL,
  FUNCAO_PREGADOR,
  type DadosOrdem,
  type NomesEscala,
  type OrdemDTO,
} from "@/lib/liturgia";

async function exigirPermissao() {
  const me = await verifySession();
  if (!me.podeOrdemLiturgica) {
    throw new Error("Você não tem permissão para a liturgia do culto.");
  }
  return me;
}

function validarData(data: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || ![0, 3, 6].includes(diaSemanaDe(data))) {
    throw new Error("Data de culto inválida.");
  }
}

const NOMES_VAZIOS: NomesEscala = { diretor: "", palavraPastoral: "", pregador: "" };

/**
 * Diretor, palavra pastoral e pregador de cada data, lidos direto da escala
 * (Atribuicao) — é a única fonte desses nomes; a ordem litúrgica nunca os
 * grava de novo.
 */
async function nomesDaEscala(de: Date, ate: Date): Promise<Record<string, NomesEscala>> {
  const rows = await prisma.atribuicao.findMany({
    where: {
      data: { gte: de, lte: ate },
      funcao: { nome: { in: [FUNCAO_DIRETOR, FUNCAO_PALAVRA_PASTORAL, FUNCAO_PREGADOR] } },
    },
    select: { data: true, nomeEscalado: true, funcao: { select: { nome: true } } },
  });
  const out: Record<string, NomesEscala> = {};
  for (const r of rows) {
    const key = r.data.toISOString().slice(0, 10);
    out[key] ??= { ...NOMES_VAZIOS };
    const nome = r.nomeEscalado?.trim() ?? "";
    if (r.funcao.nome === FUNCAO_DIRETOR) out[key].diretor = nome;
    else if (r.funcao.nome === FUNCAO_PALAVRA_PASTORAL) out[key].palavraPastoral = nome;
    else if (r.funcao.nome === FUNCAO_PREGADOR) out[key].pregador = nome;
  }
  return out;
}

type OrdemRow = Prisma.OrdemLiturgicaGetPayload<object>;

function paraDTO(row: OrdemRow): OrdemDTO {
  const nf = row.nomesFinalizados as Partial<NomesEscala> | null;
  return {
    data: row.data.toISOString().slice(0, 10),
    status: row.status,
    finalizadaEm: row.finalizadaEm?.toISOString() ?? null,
    nomesFinalizados: nf
      ? { diretor: nf.diretor ?? "", palavraPastoral: nf.palavraPastoral ?? "", pregador: nf.pregador ?? "" }
      : null,
    ...normalizarDados({
      diretorNome: row.diretorNome ?? "",
      palavraPastoralNome: row.palavraPastoralNome ?? "",
      pregadorNome: row.pregadorNome ?? "",
      aberturaTipo: row.aberturaTipo as DadosOrdem["aberturaTipo"],
      aberturaObs: row.aberturaObs ?? "",
      temApresentacoes: row.temApresentacoes,
      apresentacoes: row.apresentacoes,
      louvores: row.louvores,
      tema: row.tema ?? "",
      citacao: row.citacao ?? "",
      oracoesObs: row.oracoesObs ?? "",
    }),
  };
}

export type OrdemComNomes = { ordem: OrdemDTO | null; nomes: NomesEscala };

/** Uma ordem (ou null, se ainda não foi criada) + os nomes atuais da escala daquele culto. */
export async function buscarOrdemLiturgica(data: string): Promise<OrdemComNomes> {
  await exigirPermissao();
  validarData(data);
  const dataObj = new Date(data);
  const [row, nomes] = await Promise.all([
    prisma.ordemLiturgica.findUnique({ where: { data: dataObj } }),
    nomesDaEscala(dataObj, dataObj),
  ]);
  return { ordem: row ? paraDTO(row) : null, nomes: nomes[data] ?? { ...NOMES_VAZIOS } };
}

/** Ordens já criadas num intervalo — pros botões do quadro de escala. Sem permissão = mapa vazio (não quebra a tela). */
export async function buscarOrdensDoPeriodo(dataInicio: string, dataFim: string): Promise<Record<string, OrdemDTO>> {
  const me = await verifySession();
  if (!me.podeOrdemLiturgica) return {};
  const rows = await prisma.ordemLiturgica.findMany({
    where: { data: { gte: new Date(dataInicio), lte: new Date(dataFim) } },
  });
  return Object.fromEntries(rows.map((r) => [r.data.toISOString().slice(0, 10), paraDTO(r)]));
}

export type ItemHistorico = OrdemDTO & { nomes: NomesEscala };

/** Todas as ordens, mais recentes primeiro — consulta de cultos anteriores. */
export async function buscarHistoricoOrdens(): Promise<ItemHistorico[]> {
  await exigirPermissao();
  const rows = await prisma.ordemLiturgica.findMany({ orderBy: { data: "desc" }, take: 200 });
  if (rows.length === 0) return [];
  const nomes = await nomesDaEscala(rows[rows.length - 1].data, rows[0].data);
  return rows.map((r) => {
    const dto = paraDTO(r);
    return { ...dto, nomes: nomes[dto.data] ?? { ...NOMES_VAZIOS } };
  });
}

/** `nomes` = nomes da ESCALA (os efetivos saem de nomesEfetivos(ordem, nomes)). */
export type ResultadoSalvar = { ok: true; ordem: OrdemDTO; nomes: NomesEscala } | { ok: false; erros: string[] };

/**
 * Salva como rascunho (aceita campos vazios) ou finaliza (valida tudo de
 * novo aqui no servidor). Ao finalizar, guarda uma foto dos nomes da escala
 * — é ela que permite avisar depois que alguém foi trocado na escala e o
 * material compartilhado precisa ser gerado de novo.
 */
export async function salvarOrdemLiturgica(
  data: string,
  dadosBrutos: Partial<DadosOrdem>,
  finalizar: boolean
): Promise<ResultadoSalvar> {
  await exigirPermissao();
  validarData(data);
  const dados = normalizarDados(dadosBrutos);
  const dataObj = new Date(data);
  const nomes = (await nomesDaEscala(dataObj, dataObj))[data] ?? { ...NOMES_VAZIOS };
  const efetivos = nomesEfetivos(dados, nomes);

  if (finalizar) {
    const erros = errosParaFinalizar(data, dados, efetivos);
    if (erros.length > 0) return { ok: false, erros };
  }

  // Nome igual ao da escala não é "troca": fica null e continua acompanhando a escala.
  const troca = (manual: string, escala: string) => (manual && manual !== escala.toUpperCase() ? manual : null);
  const campos = {
    diretorNome: troca(dados.diretorNome, nomes.diretor),
    palavraPastoralNome: troca(dados.palavraPastoralNome, nomes.palavraPastoral),
    pregadorNome: troca(dados.pregadorNome, nomes.pregador),
    aberturaTipo: dados.aberturaTipo,
    aberturaObs: dados.aberturaObs || null,
    temApresentacoes: dados.temApresentacoes,
    apresentacoes: dados.apresentacoes,
    louvores: dados.louvores,
    tema: dados.tema || null,
    citacao: dados.citacao || null,
    oracoesObs: dados.oracoesObs || null,
    ...(finalizar
      ? { status: "FINALIZADA" as const, finalizadaEm: new Date(), nomesFinalizados: efetivos }
      : { status: "RASCUNHO" as const }),
  };

  const row = await prisma.ordemLiturgica.upsert({
    where: { data: dataObj },
    update: campos,
    create: { data: dataObj, ...campos },
  });

  revalidatePath("/liturgia-do-culto");
  revalidatePath("/admin/escala");
  revalidatePath("/escala");
  return { ok: true, ordem: paraDTO(row), nomes };
}

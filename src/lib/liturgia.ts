/**
 * Regras da Ordem Litúrgica — funções puras, sem React nem banco, usadas
 * igualmente pelo formulário, pela validação no servidor, pela imagem PNG e
 * pelo texto de WhatsApp. Assim o que sai no material compartilhado depende
 * só dos dados salvos + dos nomes atuais da escala.
 */
import { diaSemanaDe, parseIsoDate } from "./datas";

export type AberturaTipo = "LOUVOR" | "HINO_BRADO" | "AMBOS";

export const ABERTURA_OPCOES: { valor: AberturaTipo; rotulo: string }[] = [
  { valor: "LOUVOR", rotulo: "Louvor" },
  { valor: "HINO_BRADO", rotulo: "Hino do Brado" },
  { valor: "AMBOS", rotulo: "Ambos" },
];

/**
 * O que o usuário preenche. Os nomes de pessoas vêm da escala; os campos
 * *Nome abaixo só guardam uma troca feita à mão na ordem litúrgica ("" =
 * usar o nome da escala) — ver nomesEfetivos().
 */
export type DadosOrdem = {
  diretorNome: string;
  palavraPastoralNome: string;
  pregadorNome: string;
  aberturaTipo: AberturaTipo | null;
  aberturaObs: string;
  /** null = pergunta ainda não respondida. */
  temApresentacoes: boolean | null;
  apresentacoes: string[];
  louvores: string[];
  tema: string;
  citacao: string;
  oracoesObs: string;
};

export type StatusOrdem = "RASCUNHO" | "FINALIZADA";

export type OrdemDTO = DadosOrdem & {
  data: string;
  status: StatusOrdem;
  finalizadaEm: string | null;
  /** Nomes da escala no momento da finalização — pra detectar mudança depois. */
  nomesFinalizados: NomesEscala | null;
};

/** Nomes que vêm da escala do culto (nunca digitados de novo aqui). */
export type NomesEscala = { diretor: string; palavraPastoral: string; pregador: string };

/** Nome das funções na escala (Funcao.nome) de onde cada nome é buscado. */
export const FUNCAO_DIRETOR = "Diretor(a)";
export const FUNCAO_PALAVRA_PASTORAL = "Palavra Pastoral";
export const FUNCAO_PREGADOR = "Pregador";
/** Quem pode montar escala dessas funções também cuida da liturgia do culto. */
export const FUNCOES_LITURGIA = [FUNCAO_DIRETOR, FUNCAO_PALAVRA_PASTORAL, FUNCAO_PREGADOR];

export const ORDEM_VAZIA: DadosOrdem = {
  diretorNome: "",
  palavraPastoralNome: "",
  pregadorNome: "",
  aberturaTipo: null,
  aberturaObs: "",
  temApresentacoes: null,
  apresentacoes: [],
  louvores: [""],
  tema: "",
  citacao: "",
  oracoesObs: "",
};

export const MAX_LOUVORES = 20;
export const MAX_APRESENTACOES = 10;

const DIA_CABECALHO: Record<number, string> = { 0: "DOMINGO", 3: "QUARTA-FEIRA", 6: "SÁBADO" };

/** "CULTO DE SÁBADO – 12/12" — identificado só pela data do culto. */
export function cabecalhoCulto(data: string) {
  const { m, d } = parseIsoDate(data);
  const dia = DIA_CABECALHO[diaSemanaDe(data)] ?? "";
  return `CULTO DE ${dia} – ${String(d).padStart(2, "0")}/${String(m + 1).padStart(2, "0")}`;
}

/** Palavra pastoral só existe na escala de sábado e domingo (na quarta a função é outra, "Apoio"). */
export function temPalavraPastoral(data: string) {
  const ds = diaSemanaDe(data);
  return ds === 0 || ds === 6;
}

/** Orações finais mudam conforme o dia: domingo inclui "Orações pelos propósitos". */
export function itensOracoes(data: string) {
  return diaSemanaDe(data) === 0 ? ["Orações finais", "Orações pelos propósitos"] : ["Orações finais"];
}

export const ITENS_ENCERRAMENTO = ["Agradecimentos finais", "Bênção apostólica"];

function limpo(v: string | null | undefined) {
  return (v ?? "").replace(/\s+/g, " ").trim();
}

/** Tudo o que é digitado na liturgia fica em CAIXA ALTA. */
function caixaAlta(v: string | null | undefined) {
  return limpo(v).toLocaleUpperCase("pt-BR");
}

/** Normaliza o que veio do formulário (ou do cliente, no servidor) antes de gravar. */
export function normalizarDados(d: Partial<DadosOrdem>): DadosOrdem {
  const aberturaTipo = ABERTURA_OPCOES.some((o) => o.valor === d.aberturaTipo) ? (d.aberturaTipo as AberturaTipo) : null;
  const temApresentacoes = typeof d.temApresentacoes === "boolean" ? d.temApresentacoes : null;
  const lista = (v: unknown, max: number) =>
    (Array.isArray(v) ? v : []).slice(0, max).map((x) => (typeof x === "string" ? caixaAlta(x) : ""));
  const nome = caixaAlta;
  return {
    diretorNome: nome(d.diretorNome),
    palavraPastoralNome: nome(d.palavraPastoralNome),
    pregadorNome: nome(d.pregadorNome),
    aberturaTipo,
    aberturaObs: caixaAlta(d.aberturaObs),
    temApresentacoes,
    // Respondeu "Não": a lista some de vez (não fica lixo escondido no banco).
    apresentacoes: temApresentacoes ? lista(d.apresentacoes, MAX_APRESENTACOES) : [],
    louvores: lista(d.louvores, MAX_LOUVORES),
    tema: caixaAlta(d.tema),
    citacao: caixaAlta(d.citacao),
    oracoesObs: (d.oracoesObs ?? "").trim().toLocaleUpperCase("pt-BR"),
  };
}

/**
 * Nomes que valem no material: o digitado à mão na ordem litúrgica, se
 * houver; senão o da escala. Assim uma troca na escala continua chegando
 * sozinha, a não ser que a pessoa tenha escolhido outro nome aqui.
 */
export function nomesEfetivos(
  d: Pick<DadosOrdem, "diretorNome" | "palavraPastoralNome" | "pregadorNome">,
  escala: NomesEscala
): NomesEscala {
  return {
    diretor: limpo(d.diretorNome) || escala.diretor,
    palavraPastoral: limpo(d.palavraPastoralNome) || escala.palavraPastoral,
    pregador: limpo(d.pregadorNome) || escala.pregador,
  };
}

/** Campos obrigatórios pra FINALIZAR (rascunho aceita qualquer coisa). Lista vazia = pode finalizar. */
export function errosParaFinalizar(data: string, d: DadosOrdem, nomes: NomesEscala): string[] {
  const erros: string[] = [];
  if (!d.aberturaTipo) erros.push("Escolha o tipo de abertura (Louvor, Hino do Brado ou Ambos).");
  if (!nomes.diretor) erros.push("Informe quem fará a direção do culto.");
  if (temPalavraPastoral(data) && !nomes.palavraPastoral) erros.push("Informe quem fará a palavra pastoral.");
  if (d.temApresentacoes === null) erros.push("Responda se teremos apresentações especiais.");
  if (d.temApresentacoes) {
    if (d.apresentacoes.length === 0) erros.push("Descreva pelo menos uma apresentação especial.");
    else if (d.apresentacoes.some((a) => !limpo(a))) erros.push("Há apresentação especial sem descrição.");
  }
  if (d.louvores.length === 0) erros.push("Informe quantos louvores teremos.");
  else if (d.louvores.some((l) => !limpo(l))) erros.push("Preencha o nome de todos os louvores.");
  if (!nomes.pregador) erros.push("Informe o preletor.");
  if (!d.tema) erros.push("Preencha o tema da mensagem.");
  if (!d.citacao) erros.push("Preencha a citação bíblica.");
  return erros;
}

/** Quais nomes mudaram na escala depois da finalização (vazio = material ainda vale). */
export function nomesAlterados(ordem: Pick<OrdemDTO, "status" | "nomesFinalizados">, atuais: NomesEscala) {
  if (ordem.status !== "FINALIZADA" || !ordem.nomesFinalizados) return [];
  const rotulos: Record<keyof NomesEscala, string> = {
    diretor: "Diretor(a)",
    palavraPastoral: "Palavra pastoral",
    pregador: "Preletor",
  };
  const out: { rotulo: string; antes: string; agora: string }[] = [];
  for (const k of Object.keys(rotulos) as (keyof NomesEscala)[]) {
    const antes = limpo(ordem.nomesFinalizados[k]).toUpperCase();
    const agora = limpo(atuais[k]).toUpperCase();
    if (antes !== agora) out.push({ rotulo: rotulos[k], antes, agora });
  }
  return out;
}

// ---- conteúdo final (imagem e texto usam exatamente a mesma estrutura) ----

export type LinhaSecao = { rotulo?: string; texto: string; icone?: "microfone" | "musica" };
export type Secao = { titulo: string; linhas: LinhaSecao[]; nota?: string };

function aberturaTexto(d: DadosOrdem) {
  if (d.aberturaTipo === "LOUVOR") return "Louvor";
  if (d.aberturaTipo === "HINO_BRADO") return "Hino do Brado";
  if (d.aberturaTipo === "AMBOS") return "Hino do Brado e Louvor";
  return "";
}

export function nomeLouvor(i: number) {
  return `Louvor ${String(i + 1).padStart(2, "0")}`;
}

/** Seções do material final, na ordem do culto. "Não" em apresentações = a seção nem aparece. */
export function secoesOrdem(data: string, d: DadosOrdem, nomes: NomesEscala): Secao[] {
  const secoes: Secao[] = [];

  const abertura: LinhaSecao[] = [];
  if (d.aberturaTipo) abertura.push({ texto: aberturaTexto(d), icone: d.aberturaTipo === "HINO_BRADO" ? undefined : "musica" });
  if (d.aberturaObs) abertura.push({ texto: d.aberturaObs });
  secoes.push({ titulo: "Abertura", linhas: abertura });

  if (temPalavraPastoral(data)) {
    secoes.push({ titulo: "Palavra pastoral", linhas: nomes.palavraPastoral ? [{ texto: nomes.palavraPastoral, icone: "microfone" }] : [] });
  }

  const apresentacoes = d.temApresentacoes ? d.apresentacoes.filter((a) => limpo(a)) : [];
  if (apresentacoes.length > 0) {
    secoes.push({ titulo: "Apresentações especiais", linhas: apresentacoes.map((a) => ({ texto: a })) });
  }

  secoes.push({
    titulo: "Louvores",
    linhas: d.louvores
      .map((l, i) => ({ rotulo: nomeLouvor(i), texto: limpo(l), icone: "musica" as const }))
      .filter((l) => l.texto),
  });

  const mensagem: LinhaSecao[] = [];
  if (nomes.pregador) mensagem.push({ rotulo: "Preletor", texto: nomes.pregador, icone: "microfone" });
  if (d.tema) mensagem.push({ rotulo: "Tema", texto: d.tema });
  if (d.citacao) mensagem.push({ rotulo: "Texto bíblico", texto: d.citacao });
  secoes.push({ titulo: "Mensagem", linhas: mensagem });

  secoes.push({
    titulo: "Orações finais",
    linhas: itensOracoes(data).map((t) => ({ texto: t })),
    nota: d.oracoesObs || undefined,
  });

  secoes.push({ titulo: "Encerramento", linhas: ITENS_ENCERRAMENTO.map((t) => ({ texto: t })) });

  // Material final todo em CAIXA ALTA (títulos, rótulos e textos).
  const U = (t: string) => t.toLocaleUpperCase("pt-BR");
  return secoes
    .filter((s) => s.linhas.length > 0 || s.nota)
    .map((s) => ({
      ...s,
      titulo: U(s.titulo),
      nota: s.nota && U(s.nota),
      linhas: s.linhas.map((l) => ({ ...l, rotulo: l.rotulo && U(l.rotulo), texto: U(l.texto) })),
    }));
}

/** Texto para WhatsApp: *negrito*, divisões e espaçamento entre as etapas. */
export function textoWhatsapp(data: string, d: DadosOrdem, nomes: NomesEscala): string {
  const linhas: string[] = [];
  linhas.push("*LITURGIA DO CULTO*");
  linhas.push(`*${cabecalhoCulto(data)}*`);
  linhas.push("PROMESSA VILA CAMARGO");
  if (nomes.diretor) {
    linhas.push("");
    linhas.push(`🎤 *DIREÇÃO:* ${nomes.diretor.toLocaleUpperCase("pt-BR")}`);
  }
  secoesOrdem(data, d, nomes).forEach((s, i) => {
    linhas.push("");
    linhas.push("━━━━━━━━━━━━━━");
    linhas.push(`*${i + 1}. ${s.titulo}*`);
    for (const l of s.linhas) {
      const marca = l.icone === "microfone" ? "🎤" : l.icone === "musica" ? "🎵" : "•";
      linhas.push(l.rotulo ? `${marca} *${l.rotulo}:* ${l.texto}` : `${marca} ${l.texto}`);
    }
    if (s.nota) linhas.push(`_${s.nota.replace(/\n+/g, " ")}_`);
  });
  linhas.push("");
  linhas.push("━━━━━━━━━━━━━━");
  linhas.push("_DEUS ABENÇOE NOSSO CULTO!_ 🙏");
  return linhas.join("\n");
}

/** Nome do arquivo PNG: "Liturgia do culto Sabado 12-12-2026.png". */
export function nomeArquivoImagem(data: string) {
  const { y, m, d } = parseIsoDate(data);
  const dia = ({ 0: "Domingo", 3: "Quarta", 6: "Sabado" } as Record<number, string>)[diaSemanaDe(data)] ?? "Culto";
  return `Liturgia do culto ${dia} ${String(d).padStart(2, "0")}-${String(m + 1).padStart(2, "0")}-${y}.png`;
}

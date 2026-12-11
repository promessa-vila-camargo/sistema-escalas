"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Icon, { Spinner } from "@/components/ui/Icon";
import { salvarOrdemLiturgica } from "@/lib/actions/liturgia";
import {
  ABERTURA_OPCOES,
  ITENS_ENCERRAMENTO,
  MAX_APRESENTACOES,
  MAX_LOUVORES,
  ORDEM_VAZIA,
  cabecalhoCulto,
  errosParaFinalizar,
  itensOracoes,
  nomeLouvor,
  nomesAlterados,
  nomesEfetivos,
  normalizarDados,
  temPalavraPastoral,
  type DadosOrdem,
  type NomesEscala,
  type OrdemDTO,
} from "@/lib/liturgia";
import { fmtDataExtenso } from "@/lib/datas";
import PopupLiturgia from "./PopupLiturgia";

function Etapa({
  numero,
  titulo,
  children,
  dica,
}: {
  numero: number;
  titulo: string;
  dica?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex gap-3.5 sm:gap-5">
      <div className="flex flex-none flex-col items-center">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-700 font-heading text-[13px] font-bold text-white tabular-nums">
          {numero}
        </span>
        <span className="mt-2 w-px flex-1 bg-line" />
      </div>
      <div className="min-w-0 flex-1 pb-8">
        <h2 className="pt-1 font-heading text-[15px] font-bold tracking-[0.04em] text-ink-900 uppercase">{titulo}</h2>
        {dica && <p className="mt-0.5 text-[12.5px] text-ink-500">{dica}</p>}
        <div className="mt-3">{children}</div>
      </div>
    </section>
  );
}

/**
 * Tudo na liturgia é em CAIXA ALTA: converte já no campo enquanto a pessoa
 * digita, mantendo o cursor no lugar (troca o valor no próprio elemento
 * antes do React renderizar, então ele não pula pro fim).
 */
function emMaiusculas(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
  const el = e.target;
  const maiusculo = el.value.toLocaleUpperCase("pt-BR");
  if (maiusculo !== el.value) {
    const { selectionStart, selectionEnd } = el;
    el.value = maiusculo;
    el.setSelectionRange(selectionStart, selectionEnd);
  }
  return maiusculo;
}

/**
 * Nome que vem pré-preenchido da escala, mas pode ser trocado só nesta
 * ordem litúrgica (a escala não muda). Vazio = volta a usar o da escala.
 */
function NomeEditavel({
  rotulo,
  valor,
  daEscala,
  onChange,
}: {
  rotulo: string;
  valor: string;
  daEscala: string;
  onChange: (v: string) => void;
}) {
  const trocado = valor.trim() !== "" && valor.trim().toUpperCase() !== daEscala.toUpperCase();
  return (
    <label className="flex flex-col gap-1">
      <span className="flex flex-wrap items-center gap-x-2 text-[12.5px] font-semibold text-ink-700">
        {rotulo}
        {trocado ? (
          <span className="font-normal text-orange-700">
            alterado só nesta liturgia{daEscala && <> · na escala: {daEscala}</>}
          </span>
        ) : daEscala ? (
          <span className="font-normal text-ink-400">puxado da escala</span>
        ) : (
          <span className="font-normal text-orange-700">não preenchido na escala — digite o nome</span>
        )}
      </span>
      <span className="flex items-center gap-2">
        <input
          className="input text-[16px] uppercase sm:text-sm"
          value={valor}
          placeholder={daEscala || "Nome"}
          maxLength={80}
          onChange={(e) => onChange(emMaiusculas(e))}
        />
        {trocado && daEscala && (
          <button type="button" className="btn-ghost btn-sm flex-none text-brand-700" onClick={() => onChange(daEscala)}>
            Usar da escala
          </button>
        )}
      </span>
    </label>
  );
}

function Opcao({
  ativo,
  onClick,
  children,
  name,
}: {
  ativo: boolean;
  onClick: () => void;
  children: React.ReactNode;
  name: string;
}) {
  return (
    <label
      className={
        "flex h-11 cursor-pointer items-center justify-center gap-2 rounded-[10px] border px-3 text-[13.5px] font-semibold transition-colors select-none has-focus-visible:ring-3 has-focus-visible:ring-brand-100 " +
        (ativo
          ? "border-brand-700 bg-brand-50 text-brand-800"
          : "border-line-strong bg-white text-ink-700 hover:border-ink-300")
      }
    >
      <input type="radio" name={name} checked={ativo} onChange={onClick} className="sr-only" />
      <span
        className={
          "flex h-4 w-4 flex-none items-center justify-center rounded-full border-[1.5px] " +
          (ativo ? "border-brand-700" : "border-ink-300")
        }
      >
        {ativo && <span className="h-2 w-2 rounded-full bg-brand-700" />}
      </span>
      {children}
    </label>
  );
}

export default function FormLiturgia({
  data,
  ordemInicial,
  nomes: nomesIniciais,
  voltarPara,
  abrirCompartilhar,
}: {
  data: string;
  ordemInicial: OrdemDTO | null;
  nomes: NomesEscala;
  /** Tela de onde veio (escala do mês) — botão "Voltar". */
  voltarPara: string;
  /** Abre direto no pop-up (vindo de "Visualizar"/"Compartilhar" já finalizada). */
  abrirCompartilhar?: boolean;
}) {
  const router = useRouter();
  const [dados, setDados] = useState<DadosOrdem>(() => {
    // Campos de nome já abrem com o nome da escala (ou o trocado à mão, se houver).
    const iniciais = {
      diretorNome: ordemInicial?.diretorNome || nomesIniciais.diretor,
      palavraPastoralNome: ordemInicial?.palavraPastoralNome || nomesIniciais.palavraPastoral,
      pregadorNome: ordemInicial?.pregadorNome || nomesIniciais.pregador,
    };
    if (!ordemInicial) return { ...ORDEM_VAZIA, ...iniciais };
    const { aberturaTipo, aberturaObs, temApresentacoes, apresentacoes, louvores, tema, citacao, oracoesObs } =
      ordemInicial;
    return {
      ...iniciais,
      aberturaTipo,
      aberturaObs,
      temApresentacoes,
      apresentacoes: temApresentacoes && apresentacoes.length === 0 ? [""] : apresentacoes,
      louvores: louvores.length > 0 ? louvores : [""],
      tema,
      citacao,
      oracoesObs,
    };
  });
  const [ordem, setOrdem] = useState(ordemInicial);
  const [nomes, setNomes] = useState(nomesIniciais);
  const [salvando, setSalvando] = useState<null | "rascunho" | "finalizar">(null);
  const [erros, setErros] = useState<string[]>([]);
  const [aviso, setAviso] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  const [popup, setPopup] = useState(Boolean(abrirCompartilhar && ordemInicial?.status === "FINALIZADA"));
  const [alterado, setAlterado] = useState(false);
  const [qtdTexto, setQtdTexto] = useState(String(dados.louvores.length));
  const errosRef = useRef<HTMLDivElement>(null);

  const domingo = itensOracoes(data).length > 1;
  /** Nomes que valem no material agora (digitado aqui, senão o da escala). */
  const efetivos = nomesEfetivos(dados, nomes);
  // Aviso compara o que foi finalizado com o que a ordem SALVA usaria hoje.
  const alteracoes = ordem ? nomesAlterados(ordem, nomesEfetivos(ordem, nomes)) : [];

  // Avisa antes de sair da página com alterações não salvas.
  useEffect(() => {
    function antesDeSair(e: BeforeUnloadEvent) {
      if (alterado) e.preventDefault();
    }
    window.addEventListener("beforeunload", antesDeSair);
    return () => window.removeEventListener("beforeunload", antesDeSair);
  }, [alterado]);

  function mudar(parcial: Partial<DadosOrdem>) {
    setDados((d) => ({ ...d, ...parcial }));
    setAlterado(true);
    if (erros.length > 0) setErros([]);
  }

  function mostrarAviso(tipo: "sucesso" | "erro", texto: string) {
    setAviso({ tipo, texto });
    setTimeout(() => setAviso((a) => (a?.texto === texto ? null : a)), tipo === "erro" ? 6000 : 3000);
  }

  // ---- louvores ----
  function definirQuantidade(valor: string) {
    setQtdTexto(valor);
    const n = Number.parseInt(valor, 10);
    if (!Number.isFinite(n)) return;
    const qtd = Math.max(1, Math.min(MAX_LOUVORES, n));
    const atuais = dados.louvores;
    mudar({
      louvores: qtd >= atuais.length ? [...atuais, ...Array(qtd - atuais.length).fill("")] : atuais.slice(0, qtd),
    });
  }

  function setLouvores(lista: string[]) {
    mudar({ louvores: lista });
    setQtdTexto(String(lista.length));
  }

  function moverLouvor(i: number, delta: number) {
    const j = i + delta;
    if (j < 0 || j >= dados.louvores.length) return;
    const nova = [...dados.louvores];
    [nova[i], nova[j]] = [nova[j], nova[i]];
    setLouvores(nova);
  }

  // ---- salvar ----
  async function salvar(finalizar: boolean) {
    const limpos = normalizarDados(dados);
    if (finalizar) {
      const locais = errosParaFinalizar(data, limpos, nomesEfetivos(limpos, nomes));
      if (locais.length > 0) {
        setErros(locais);
        requestAnimationFrame(() => errosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        return;
      }
    }
    setSalvando(finalizar ? "finalizar" : "rascunho");
    try {
      const r = await salvarOrdemLiturgica(data, limpos, finalizar);
      if (!r.ok) {
        setErros(r.erros);
        requestAnimationFrame(() => errosRef.current?.scrollIntoView({ behavior: "smooth", block: "center" }));
        return;
      }
      setOrdem(r.ordem);
      setNomes(r.nomes);
      setAlterado(false);
      setErros([]);
      router.refresh();
      if (finalizar) setPopup(true);
      else mostrarAviso("sucesso", "Rascunho salvo");
    } catch (e) {
      mostrarAviso("erro", e instanceof Error ? e.message : "Não foi possível salvar. Tente de novo.");
    } finally {
      setSalvando(null);
    }
  }

  const status = ordem?.status;
  let numero = 0;
  const prox = () => ++numero;

  return (
    <div className="mx-auto max-w-3xl">
      <Link href={voltarPara} className="btn-ghost btn-sm -ml-3 text-ink-500">
        <Icon name="chevronLeft" size={16} />
        Voltar para a escala
      </Link>

      <header className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="eyebrow">Liturgia do culto</div>
          <h1 className="mt-1.5 font-heading text-[26px] leading-tight font-bold text-ink-900 sm:text-[30px]">
            {cabecalhoCulto(data)}
          </h1>
          <p className="mt-1 text-[13px] text-ink-500">{fmtDataExtenso(data)}</p>
        </div>
        <div className="flex items-center gap-2">
          {status === "FINALIZADA" ? (
            <span className="badge-positive">
              <Icon name="check" size={13} strokeWidth={2.25} /> Finalizada
            </span>
          ) : status === "RASCUNHO" ? (
            <span className="badge-neutral">Rascunho</span>
          ) : (
            <span className="badge-negative">Nova</span>
          )}
          {status === "FINALIZADA" && (
            <button type="button" className="btn-secondary btn-sm" onClick={() => setPopup(true)}>
              <Icon name="eye" size={15} className="text-ink-500" />
              Visualizar
            </button>
          )}
        </div>
      </header>

      {alteracoes.length > 0 && (
        <div className="mt-5 flex items-start gap-2 rounded-[12px] border border-orange-200 bg-orange-50 px-4 py-3 text-[13px] text-orange-700">
          <Icon name="alert" size={17} className="mt-px flex-none" />
          <div>
            <b>A escala mudou depois que esta liturgia foi finalizada</b> (
            {alteracoes.map((a) => `${a.rotulo}: ${a.agora || "vazio"}`).join("; ")}). Finalize de novo para gerar o
            material atualizado.
          </div>
        </div>
      )}

      <div className="card mt-6 px-4! py-5! sm:px-7!">
        <NomeEditavel
          rotulo="Direção do culto"
          valor={dados.diretorNome}
          daEscala={nomes.diretor}
          onChange={(v) => mudar({ diretorNome: v })}
        />
      </div>

      <div className="card mt-4 px-4! pt-6! pb-0! sm:px-7!">
        <Etapa numero={prox()} titulo="Abertura">
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {ABERTURA_OPCOES.map((o) => (
              <Opcao key={o.valor} name="abertura" ativo={dados.aberturaTipo === o.valor} onClick={() => mudar({ aberturaTipo: o.valor })}>
                {o.rotulo}
              </Opcao>
            ))}
          </div>
          <input
            className="input mt-2.5 text-[16px] sm:text-sm"
            placeholder="Nome do louvor ou observação (opcional)"
            value={dados.aberturaObs}
            maxLength={200}
            onChange={(e) => mudar({ aberturaObs: emMaiusculas(e) })}
          />
        </Etapa>

        {temPalavraPastoral(data) && (
          <Etapa numero={prox()} titulo="Palavra pastoral">
            <NomeEditavel
              rotulo="Responsável"
              valor={dados.palavraPastoralNome}
              daEscala={nomes.palavraPastoral}
              onChange={(v) => mudar({ palavraPastoralNome: v })}
            />
          </Etapa>
        )}

        <Etapa numero={prox()} titulo="Apresentações especiais" dica="Teremos apresentações especiais?">
          <div className="grid grid-cols-2 gap-2 sm:max-w-xs">
            <Opcao
              name="apresentacoes"
              ativo={dados.temApresentacoes === true}
              onClick={() =>
                mudar({ temApresentacoes: true, apresentacoes: dados.apresentacoes.length > 0 ? dados.apresentacoes : [""] })
              }
            >
              Sim
            </Opcao>
            <Opcao name="apresentacoes" ativo={dados.temApresentacoes === false} onClick={() => mudar({ temApresentacoes: false })}>
              Não
            </Opcao>
          </div>
          {dados.temApresentacoes && (
            <div className="mt-3 flex animate-pop-in flex-col gap-2">
              {dados.apresentacoes.map((a, i) => (
                <div key={i} className="flex items-center gap-2">
                  <input
                    className="input text-[16px] sm:text-sm"
                    placeholder="Ex.: teatro, dança, apresentação infantil, testemunho…"
                    value={a}
                    maxLength={200}
                    aria-label={`Apresentação ${i + 1}`}
                    onChange={(e) => {
                      const nova = [...dados.apresentacoes];
                      nova[i] = emMaiusculas(e);
                      mudar({ apresentacoes: nova });
                    }}
                  />
                  {dados.apresentacoes.length > 1 && (
                    <button
                      type="button"
                      className="btn-icon"
                      aria-label={`Remover apresentação ${i + 1}`}
                      onClick={() => mudar({ apresentacoes: dados.apresentacoes.filter((_, k) => k !== i) })}
                    >
                      <Icon name="trash" size={17} />
                    </button>
                  )}
                </div>
              ))}
              {dados.apresentacoes.length < MAX_APRESENTACOES && (
                <button
                  type="button"
                  className="btn-ghost btn-sm self-start text-brand-700"
                  onClick={() => mudar({ apresentacoes: [...dados.apresentacoes, ""] })}
                >
                  <Icon name="plus" size={15} />
                  Adicionar apresentação
                </button>
              )}
            </div>
          )}
        </Etapa>

        <Etapa numero={prox()} titulo="Louvores">
          <label className="flex items-center gap-3">
            <span className="text-[13.5px] font-medium text-ink-700">Quantos louvores teremos?</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={MAX_LOUVORES}
              className="input w-20 text-center text-[16px] tabular-nums sm:text-sm"
              value={qtdTexto}
              onChange={(e) => definirQuantidade(e.target.value)}
              onBlur={() => setQtdTexto(String(dados.louvores.length))}
            />
          </label>
          <ol className="mt-3 flex flex-col gap-2">
            {dados.louvores.map((l, i) => (
              <li key={i} className="flex items-center gap-2">
                <span className="w-6 flex-none text-[12.5px] font-semibold text-ink-500 tabular-nums sm:w-[74px]">
                  <span className="sm:hidden">{String(i + 1).padStart(2, "0")}</span>
                  <span className="max-sm:hidden">{nomeLouvor(i)}</span>
                </span>
                <input
                  className="input text-[16px] sm:text-sm"
                  placeholder="Nome do louvor"
                  value={l}
                  maxLength={150}
                  aria-label={nomeLouvor(i)}
                  onChange={(e) => {
                    const nova = [...dados.louvores];
                    nova[i] = emMaiusculas(e);
                    mudar({ louvores: nova });
                  }}
                />
                <div className="-mr-1 flex flex-none">
                  <button
                    type="button"
                    className="btn-icon h-9 w-7 sm:w-8"
                    aria-label={`Subir ${nomeLouvor(i)}`}
                    disabled={i === 0}
                    onClick={() => moverLouvor(i, -1)}
                  >
                    <Icon name="chevronDown" size={17} className="rotate-180" />
                  </button>
                  <button
                    type="button"
                    className="btn-icon h-9 w-7 sm:w-8"
                    aria-label={`Descer ${nomeLouvor(i)}`}
                    disabled={i === dados.louvores.length - 1}
                    onClick={() => moverLouvor(i, 1)}
                  >
                    <Icon name="chevronDown" size={17} />
                  </button>
                  <button
                    type="button"
                    className="btn-icon h-9 w-7 sm:w-8"
                    aria-label={`Remover ${nomeLouvor(i)}`}
                    disabled={dados.louvores.length === 1}
                    onClick={() => setLouvores(dados.louvores.filter((_, k) => k !== i))}
                  >
                    <Icon name="trash" size={16} />
                  </button>
                </div>
              </li>
            ))}
          </ol>
        </Etapa>

        <Etapa numero={prox()} titulo="Mensagem">
          <div className="flex flex-col gap-2.5">
            <NomeEditavel
              rotulo="Preletor"
              valor={dados.pregadorNome}
              daEscala={nomes.pregador}
              onChange={(v) => mudar({ pregadorNome: v })}
            />
            <label className="flex flex-col gap-1">
              <span className="text-[12.5px] font-semibold text-ink-700">Tema da mensagem</span>
              <input
                className="input text-[16px] sm:text-sm"
                value={dados.tema}
                maxLength={200}
                onChange={(e) => mudar({ tema: emMaiusculas(e) })}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[12.5px] font-semibold text-ink-700">Citação bíblica</span>
              <input
                className="input text-[16px] sm:text-sm"
                placeholder="Livro, capítulo e versículos — ex.: João 3:16-18"
                value={dados.citacao}
                maxLength={150}
                onChange={(e) => mudar({ citacao: emMaiusculas(e) })}
              />
            </label>
          </div>
        </Etapa>

        <Etapa numero={prox()} titulo="Orações finais" dica={domingo ? "Culto de domingo" : undefined}>
          <ul className="flex flex-col gap-1.5">
            {itensOracoes(data).map((t) => (
              <li key={t} className="flex items-center gap-2 text-[13.5px] font-medium text-ink-800">
                <Icon name="check" size={15} className="text-green-600" /> {t}
              </li>
            ))}
          </ul>
          <textarea
            rows={2}
            className="input mt-2.5 text-[16px] sm:text-sm"
            placeholder="Observações ou orientações (opcional)"
            value={dados.oracoesObs}
            maxLength={500}
            onChange={(e) => mudar({ oracoesObs: emMaiusculas(e) })}
          />
        </Etapa>

        <Etapa numero={prox()} titulo="Encerramento">
          <ul className="flex flex-col gap-1.5">
            {ITENS_ENCERRAMENTO.map((t) => (
              <li key={t} className="flex items-center gap-2 text-[13.5px] font-medium text-ink-800">
                <Icon name="check" size={15} className="text-green-600" /> {t}
              </li>
            ))}
          </ul>
        </Etapa>
      </div>

      {erros.length > 0 && (
        <div ref={errosRef} role="alert" className="mt-4 rounded-[12px] border border-red-500/30 bg-red-50 px-4 py-3">
          <div className="flex items-center gap-2 text-[13.5px] font-semibold text-red-700">
            <Icon name="alert" size={17} /> Falta preencher para finalizar:
          </div>
          <ul className="mt-1.5 list-disc pl-9 text-[13px] text-red-700">
            {erros.map((e) => (
              <li key={e}>{e}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="sticky bottom-0 z-10 -mx-4 mt-5 border-t border-line bg-paper/95 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] backdrop-blur sm:static sm:mx-0 sm:border-0 sm:bg-transparent sm:px-0 sm:backdrop-blur-none">
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" className="btn-secondary" onClick={() => salvar(false)} disabled={salvando !== null}>
            {salvando === "rascunho" ? <Spinner size={16} /> : <Icon name="save" size={17} className="text-ink-500" />}
            Salvar rascunho
          </button>
          <button type="button" className="btn-primary" onClick={() => salvar(true)} disabled={salvando !== null}>
            {salvando === "finalizar" ? <Spinner size={16} /> : <Icon name="checkCircle" size={17} />}
            Finalizar liturgia do culto
          </button>
        </div>
      </div>

      {popup && ordem && (
        <PopupLiturgia
          data={data}
          dados={normalizarDados(dados)}
          nomes={efetivos}
          alteracoes={alteracoes}
          onAtualizarMaterial={() => salvar(true)}
          onEditar={() => {
            setPopup(false);
            window.scrollTo({ top: 0, behavior: "smooth" });
          }}
          onFechar={() => setPopup(false)}
        />
      )}

      {aviso && (
        <div
          role="status"
          className={
            "fixed bottom-24 left-1/2 z-[60] flex -translate-x-1/2 animate-rise-in items-center gap-2 rounded-full px-4 py-2.5 text-[13.5px] font-semibold text-white shadow-soft-lift sm:bottom-5 sm:left-auto sm:right-6 sm:translate-x-0 " +
            (aviso.tipo === "sucesso" ? "bg-ink-900" : "bg-red-600")
          }
        >
          <Icon name={aviso.tipo === "sucesso" ? "checkCircle" : "alert"} size={17} />
          {aviso.texto}
        </div>
      )}
    </div>
  );
}

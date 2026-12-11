"use client";

/* eslint-disable @next/next/no-img-element -- a prévia é um blob gerado na hora, não passa pelo next/image */
import { useEffect, useState } from "react";
import Modal from "@/components/ui/Modal";
import Icon, { Spinner } from "@/components/ui/Icon";
import {
  cabecalhoCulto,
  nomeArquivoImagem,
  textoWhatsapp,
  type DadosOrdem,
  type NomesEscala,
} from "@/lib/liturgia";
import { gerarImagemOrdem } from "./gerarImagem";

type Alteracao = { rotulo: string; antes: string; agora: string };

function baixar(blob: Blob, nome: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = nome;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

function abrirWhatsapp(texto: string) {
  window.open(`https://wa.me/?text=${encodeURIComponent(texto)}`, "_blank", "noopener,noreferrer");
}

/**
 * Pop-up de visualização e compartilhamento: aba Imagem (PNG 1080px gerado
 * na hora) e aba Texto (formatado pro WhatsApp). Nada é enviado sozinho —
 * cada botão só abre o compartilhamento/WhatsApp pra pessoa confirmar.
 */
export default function PopupLiturgia({
  data,
  dados,
  nomes,
  alteracoes = [],
  onAtualizarMaterial,
  onEditar,
  onFechar,
}: {
  data: string;
  dados: DadosOrdem;
  nomes: NomesEscala;
  /** Nomes trocados na escala depois da finalização — mostra aviso pra gerar de novo. */
  alteracoes?: Alteracao[];
  /** Finaliza de novo com os nomes atuais (some com o aviso). */
  onAtualizarMaterial?: () => Promise<void>;
  onEditar: () => void;
  onFechar: () => void;
}) {
  const [aba, setAba] = useState<"imagem" | "texto">("imagem");
  const [imagem, setImagem] = useState<{ blob: Blob; url: string } | null>(null);
  const [erroImagem, setErroImagem] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [atualizando, setAtualizando] = useState(false);
  const texto = textoWhatsapp(data, dados, nomes);

  useEffect(() => {
    let cancelado = false;
    let url: string | null = null;
    gerarImagemOrdem(data, dados, nomes)
      .then((blob) => {
        if (cancelado) return;
        url = URL.createObjectURL(blob);
        setImagem({ blob, url });
      })
      .catch((e) => !cancelado && setErroImagem(e instanceof Error ? e.message : "Erro ao gerar a imagem."));
    return () => {
      cancelado = true;
      if (url) URL.revokeObjectURL(url);
    };
    // A imagem só depende do conteúdo — serializa pra não regerar a cada render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data, JSON.stringify(dados), JSON.stringify(nomes)]);

  function mostrar(msg: string) {
    setAviso(msg);
    setTimeout(() => setAviso((atual) => (atual === msg ? null : atual)), 4500);
  }

  async function copiarTexto() {
    try {
      await navigator.clipboard.writeText(texto);
      mostrar("Texto copiado.");
    } catch {
      mostrar("Não foi possível copiar automaticamente — selecione o texto na aba Texto.");
      setAba("texto");
    }
  }

  async function compartilharTudo() {
    if (!imagem) return;
    const arquivo = new File([imagem.blob], nomeArquivoImagem(data), { type: "image/png" });
    const pacote: ShareData = { files: [arquivo], text: texto, title: `Liturgia do culto · ${cabecalhoCulto(data)}` };
    if (typeof navigator.share === "function" && navigator.canShare?.(pacote)) {
      try {
        await navigator.share(pacote);
      } catch (e) {
        // Usuário cancelou a janela de compartilhar — não é erro.
        if (e instanceof Error && e.name !== "AbortError") mostrar("Não foi possível compartilhar.");
      }
      return;
    }
    // Sem suporte a compartilhar arquivo (ex.: computador): baixa a imagem e abre o WhatsApp com o texto.
    baixar(imagem.blob, nomeArquivoImagem(data));
    abrirWhatsapp(texto);
    mostrar("Imagem baixada. Anexe-a na conversa do WhatsApp que acabou de abrir.");
  }

  async function atualizarMaterial() {
    if (!onAtualizarMaterial) return;
    setAtualizando(true);
    try {
      await onAtualizarMaterial();
    } finally {
      setAtualizando(false);
    }
  }

  return (
    <Modal
      largura="lg"
      onClose={onFechar}
      titulo="Liturgia do culto"
      descricao={cabecalhoCulto(data)}
      rodape={
        <div className="flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <button
              type="button"
              className="btn-primary col-span-2 bg-[#1f8f4e]! hover:bg-[#187540]! sm:col-span-1"
              onClick={() => abrirWhatsapp(texto)}
            >
              <Icon name="message" size={17} />
              WhatsApp
            </button>
            <button type="button" className="btn-secondary px-3" onClick={compartilharTudo} disabled={!imagem}>
              <Icon name="sparkle" size={16} className="text-ink-500" />
              Imagem e texto
            </button>
            <button
              type="button"
              className="btn-secondary px-3"
              onClick={() => imagem && baixar(imagem.blob, nomeArquivoImagem(data))}
              disabled={!imagem}
            >
              <Icon name="download" size={16} className="text-ink-500" />
              Baixar imagem
            </button>
            <button type="button" className="btn-secondary px-3" onClick={copiarTexto}>
              <Icon name="file" size={16} className="text-ink-500" />
              Copiar texto
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <button type="button" className="btn-ghost text-brand-700" onClick={onEditar}>
              <Icon name="note" size={16} />
              Editar liturgia do culto
            </button>
            <button type="button" className="btn-ghost" onClick={onFechar}>
              Fechar
            </button>
          </div>
        </div>
      }
    >
      <div className="flex flex-col gap-4 px-5 py-4 sm:px-6">
        {alteracoes.length > 0 && (
          <div className="flex flex-col gap-2 rounded-[12px] border border-orange-200 bg-orange-50 px-4 py-3 text-[13px] text-orange-700">
            <div className="flex items-start gap-2">
              <Icon name="alert" size={17} className="mt-px flex-none" />
              <div>
                <b>A escala mudou depois da finalização.</b> O material abaixo já usa os nomes atuais — gere e compartilhe
                novamente.
                <ul className="mt-1">
                  {alteracoes.map((a) => (
                    <li key={a.rotulo}>
                      {a.rotulo}: <s>{a.antes || "—"}</s> → <b>{a.agora || "—"}</b>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
            {onAtualizarMaterial && (
              <button
                type="button"
                className="btn-secondary btn-sm self-start"
                onClick={atualizarMaterial}
                disabled={atualizando}
              >
                {atualizando ? <Spinner size={14} /> : <Icon name="checkCircle" size={15} />}
                Marcar material como atualizado
              </button>
            )}
          </div>
        )}

        <div role="tablist" className="grid grid-cols-2 rounded-[11px] bg-ink-100 p-1">
          {(["imagem", "texto"] as const).map((a) => (
            <button
              key={a}
              type="button"
              role="tab"
              aria-selected={aba === a}
              onClick={() => setAba(a)}
              className={
                "h-9 rounded-[8px] text-[13.5px] font-semibold transition-colors " +
                (aba === a ? "bg-white text-ink-900 shadow-[0_1px_2px_rgb(20_34_53/0.1)]" : "text-ink-500 hover:text-ink-900")
              }
            >
              {a === "imagem" ? "Imagem" : "Texto"}
            </button>
          ))}
        </div>

        {aba === "imagem" ? (
          <div className="flex min-h-48 items-start justify-center rounded-[12px] bg-paper p-3 sm:p-4">
            {imagem ? (
              <img
                src={imagem.url}
                alt={`Liturgia do culto do ${cabecalhoCulto(data).toLowerCase()}`}
                className="h-auto w-full max-w-[460px] rounded-[8px] shadow-soft"
              />
            ) : erroImagem ? (
              <p className="self-center text-[13px] text-red-600">{erroImagem}</p>
            ) : (
              <span className="flex items-center gap-2 self-center text-[13px] text-ink-500">
                <Spinner size={16} /> Gerando imagem…
              </span>
            )}
          </div>
        ) : (
          <textarea
            readOnly
            value={texto}
            aria-label="Texto para WhatsApp"
            className="input min-h-[340px] resize-y font-mono text-[13px]! leading-relaxed"
            onFocus={(e) => e.currentTarget.select()}
          />
        )}
      </div>

      {aviso && (
        <div
          role="status"
          className="fixed bottom-5 left-1/2 z-[70] flex -translate-x-1/2 animate-rise-in items-center gap-2 rounded-full bg-ink-900 px-4 py-2.5 text-[13px] font-semibold text-white shadow-soft-lift"
        >
          <Icon name="checkCircle" size={16} />
          {aviso}
        </div>
      )}
    </Modal>
  );
}

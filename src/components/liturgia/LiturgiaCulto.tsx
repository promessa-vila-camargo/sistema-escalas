"use client";

import Link from "next/link";
import Icon from "@/components/ui/Icon";
import { nomesAlterados, type NomesEscala, type OrdemDTO } from "@/lib/liturgia";

/**
 * Faixa "Liturgia do culto" dentro do card de cada culto na escala:
 * Criar (ainda não existe), Editar (rascunho ou finalizada) e, depois de
 * finalizada, Visualizar e Compartilhar — que abrem o pop-up ali mesmo.
 */
export default function LiturgiaCulto({
  data,
  ordem,
  nomes,
  onAbrir,
}: {
  data: string;
  ordem: OrdemDTO | undefined;
  /** Nomes atuais da escala — pra avisar se mudaram depois da finalização. */
  nomes: NomesEscala;
  onAbrir: () => void;
}) {
  const href = `/liturgia-do-culto/${data}`;
  const mudou = ordem ? nomesAlterados(ordem, nomes).length > 0 : false;

  return (
    <div className="flex flex-col gap-2 rounded-[10px] border border-line bg-white px-3 py-2.5">
      <div className="flex items-center gap-2">
        <Icon name="list" size={16} className="text-ink-400" />
        <span className="text-[12.5px] font-semibold text-ink-800">Liturgia do culto</span>
        {ordem?.status === "FINALIZADA" && <span className="badge-positive">Finalizada</span>}
        {ordem?.status === "RASCUNHO" && <span className="badge-neutral">Rascunho</span>}
        {mudou && (
          <span className="badge-neutral" title="Algum responsável mudou na escala — gere o material de novo">
            <Icon name="alert" size={12} /> Escala mudou
          </span>
        )}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {!ordem ? (
          <Link href={href} className="btn-secondary btn-sm">
            <Icon name="plus" size={15} className="text-ink-500" /> Criar liturgia do culto
          </Link>
        ) : (
          <>
            <Link href={href} className="btn-secondary btn-sm">
              <Icon name="note" size={15} className="text-ink-500" /> Editar
            </Link>
            {ordem.status === "FINALIZADA" ? (
              <>
                <button type="button" className="btn-secondary btn-sm" onClick={onAbrir}>
                  <Icon name="eye" size={15} className="text-ink-500" /> Visualizar
                </button>
                <button type="button" className="btn-secondary btn-sm" onClick={onAbrir}>
                  <Icon name="message" size={15} className="text-ink-500" /> Compartilhar
                </button>
              </>
            ) : (
              <span className="self-center text-[11.5px] text-ink-500">Finalize para visualizar e compartilhar.</span>
            )}
          </>
        )}
      </div>
    </div>
  );
}

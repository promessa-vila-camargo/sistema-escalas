import Link from "next/link";
import { verifyOrdemLiturgica } from "@/lib/auth/dal";
import { buscarHistoricoOrdens } from "@/lib/actions/liturgia";
import { cabecalhoCulto, nomesAlterados, nomesEfetivos } from "@/lib/liturgia";
import { fmtDataExtenso, isoDate } from "@/lib/datas";
import TopNav from "@/components/TopNav";
import Icon from "@/components/ui/Icon";
import { abasOrdemLiturgica, escalaDoMes } from "./navegacao";

export const metadata = { title: "Ordem litúrgica" };

/** Histórico: todas as ordens litúrgicas — próximas primeiro, depois as de cultos anteriores. */
export default async function OrdemLiturgicaPage() {
  const user = await verifyOrdemLiturgica();
  const ordens = await buscarHistoricoOrdens();
  const h = new Date();
  const hoje = isoDate(h.getFullYear(), h.getMonth(), h.getDate());
  const proximas = ordens.filter((o) => o.data >= hoje).reverse();
  const anteriores = ordens.filter((o) => o.data < hoje);

  function lista(titulo: string, itens: typeof ordens, vazio: string) {
    return (
      <section className="mt-8">
        <div className="mb-3 flex items-center gap-3">
          <h2 className="font-heading text-[16px] font-bold text-ink-900">{titulo}</h2>
          <span className="text-[12.5px] text-ink-500">{itens.length}</span>
          <span className="h-px flex-1 bg-line" />
        </div>
        {itens.length === 0 ? (
          <div className="empty-state">{vazio}</div>
        ) : (
          <ul className="flex flex-col gap-2">
            {itens.map((o) => {
              const efetivos = nomesEfetivos(o, o.nomes);
              const mudou = nomesAlterados(o, efetivos).length > 0;
              return (
                <li key={o.data}>
                  <div className="flex flex-col gap-3 rounded-[12px] border border-line bg-white px-4 py-3 sm:flex-row sm:items-center">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-heading text-[14.5px] font-bold text-ink-900">{cabecalhoCulto(o.data)}</span>
                        {o.status === "FINALIZADA" ? (
                          <span className="badge-positive">Finalizada</span>
                        ) : (
                          <span className="badge-neutral">Rascunho</span>
                        )}
                        {mudou && (
                          <span className="badge-neutral" title="A escala mudou depois da finalização">
                            <Icon name="alert" size={12} /> Gerar de novo
                          </span>
                        )}
                      </div>
                      <div className="mt-0.5 truncate text-[12.5px] text-ink-500">
                        {fmtDataExtenso(o.data)}
                        {efetivos.pregador && ` · Preletor: ${efetivos.pregador}`}
                        {o.tema && ` · ${o.tema}`}
                      </div>
                    </div>
                    <div className="flex flex-none gap-2">
                      <Link href={`/ordem-liturgica/${o.data}`} className="btn-secondary btn-sm">
                        <Icon name="note" size={15} className="text-ink-500" /> Editar
                      </Link>
                      {o.status === "FINALIZADA" && (
                        <Link href={`/ordem-liturgica/${o.data}?ver=1`} className="btn-secondary btn-sm">
                          <Icon name="message" size={15} className="text-ink-500" /> Compartilhar
                        </Link>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    );
  }

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav user={user} tabs={abasOrdemLiturgica(user)} />
      <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-7 sm:px-6 sm:py-10">
        <div className="eyebrow">Cultos</div>
        <h1 className="mt-1.5 font-heading text-[28px] font-bold text-ink-900">Ordem litúrgica</h1>
        <p className="mt-1.5 max-w-xl text-[13.5px] text-ink-600">
          Para criar uma nova, abra a{" "}
          <Link href={escalaDoMes(user, hoje)} className="link">
            escala do mês
          </Link>{" "}
          e use o botão &quot;Ordem litúrgica&quot; no card do culto.
        </p>
        {lista("Próximos cultos", proximas, "Nenhuma ordem litúrgica para os próximos cultos ainda.")}
        {lista("Cultos anteriores", anteriores, "Nenhuma ordem litúrgica de cultos anteriores.")}
      </main>
    </div>
  );
}

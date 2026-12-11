import { notFound } from "next/navigation";
import { verifyOrdemLiturgica } from "@/lib/auth/dal";
import { buscarOrdemLiturgica } from "@/lib/actions/liturgia";
import { diaSemanaDe } from "@/lib/datas";
import TopNav from "@/components/TopNav";
import FormLiturgia from "@/components/liturgia/FormLiturgia";
import { abasOrdemLiturgica, escalaDoMes } from "../navegacao";

export const metadata = { title: "Liturgia do culto" };

export default async function OrdemLiturgicaCultoPage({
  params,
  searchParams,
}: {
  params: Promise<{ data: string }>;
  searchParams: Promise<{ ver?: string }>;
}) {
  const user = await verifyOrdemLiturgica();
  const { data } = await params;
  const { ver } = await searchParams;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data) || ![0, 3, 6].includes(diaSemanaDe(data))) notFound();

  const { ordem, nomes } = await buscarOrdemLiturgica(data);

  return (
    <div className="flex min-h-screen flex-col">
      <TopNav user={user} tabs={abasOrdemLiturgica(user)} />
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-10">
        {/* key: ao trocar de culto o formulário recomeça do zero com os dados daquele culto. */}
        <FormLiturgia
          key={data}
          data={data}
          ordemInicial={ordem}
          nomes={nomes}
          voltarPara={escalaDoMes(user, data)}
          abrirCompartilhar={ver === "1"}
        />
      </main>
    </div>
  );
}

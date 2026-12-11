import type { CurrentUser } from "@/lib/auth/dal";
import { parseIsoDate } from "@/lib/datas";

/** Mesmas abas das outras telas (admin ou voluntário), com "Liturgia do culto". */
export function abasOrdemLiturgica(user: CurrentUser) {
  if (user.role === "ADMIN") {
    return [
      { href: "/admin", label: "Início" },
      { href: "/admin/escala", label: "Escala" },
      { href: "/liturgia-do-culto", label: "Liturgia do culto" },
      { href: "/confirmacoes", label: "Confirmações" },
      { href: "/admin/pessoas", label: "Pessoas" },
    ];
  }
  return [
    { href: "/inicio", label: "Início" },
    { href: "/escala", label: "Escala" },
    { href: "/liturgia-do-culto", label: "Liturgia do culto" },
    ...(user.areasConfirmacao.length > 0 ? [{ href: "/confirmacoes", label: "Confirmações" }] : []),
    { href: "/minhas-escalas", label: "Confirmar escala" },
  ];
}

/** Escala do mês daquele culto (admin ou voluntário). */
export function escalaDoMes(user: CurrentUser, data: string) {
  const { y, m } = parseIsoDate(data);
  return `${user.role === "ADMIN" ? "/admin/escala" : "/escala"}?ano=${y}&mes=${m}`;
}

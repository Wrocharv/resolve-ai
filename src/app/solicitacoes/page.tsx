import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { ROTULO_STATUS } from "@/lib/solicitacoes/rotulos";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Minhas solicitações" };

const data = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" });

async function Lista() {
  const supabase = await criarClienteServidor();
  if (!supabase) {
    return <p className="text-muted">As solicitações ainda não estão configuradas neste ambiente.</p>;
  }
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) redirect("/entrar?destino=/solicitacoes");

  const { data: lista, error } = await supabase
    .from("requests")
    .select("id, resumo, status, categoria_sugerida, created_at")
    // Pedido apagado pela equipe (teste, engano) não aparece na lista; continua no painel da equipe, aba Apagados.
    .is("detalhes->arquivo", null)
    .order("created_at", { ascending: false })
    .limit(50);

  if (error) {
    console.error("[solicitacoes] falha ao listar", error.message);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar suas solicitações agora.
      </p>
    );
  }

  if (!lista?.length) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">Você ainda não tem solicitações.</p>
        <Link href="/" className="mt-3 inline-block rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-foreground hover:bg-cta-hover">
          Fazer um pedido
        </Link>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-3xl border border-border bg-surface">
      {lista.map((s) => (
        <li key={s.id}>
          <Link href={`/solicitacoes/${s.id}`} className="block px-5 py-4 hover:bg-surface-muted">
            <p className="font-semibold">{s.resumo}</p>
            <p className="mt-1 text-sm text-muted">
              {ROTULO_STATUS[s.status as keyof typeof ROTULO_STATUS] ?? s.status} · {s.categoria_sugerida} ·{" "}
              {data.format(new Date(s.created_at))}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function Solicitacoes() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold tracking-tight">Minhas solicitações</h1>
          <Link href="/" className="rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-foreground hover:bg-cta-hover">
            + Novo pedido
          </Link>
        </div>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista />
          </Suspense>
        </div>
      </main>
    </>
  );
}

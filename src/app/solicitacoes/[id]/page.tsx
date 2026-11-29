import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { ROTULO_STATUS } from "@/lib/solicitacoes/rotulos";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Solicitação" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

async function Detalhe({ params }: { params: PageProps<"/solicitacoes/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await criarClienteServidor();
  if (!supabase) notFound();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) redirect(`/entrar?destino=/solicitacoes/${id}`);

  // A RLS garante que só a organização dona enxerga a solicitação.
  const { data: s } = await supabase
    .from("requests")
    .select("id, resumo, descricao_original, status, categoria_sugerida, urgencia, quantidade, quantidade_unidade, orcamento_min, orcamento_max, prazo, modalidade, detalhes, created_at, cities(nome)")
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();

  const detalhes = (s.detalhes ?? {}) as { localizacao_informada?: string | null; detalhes_tecnicos?: string[] };
  const relacao = s.cities as unknown as { nome: string } | { nome: string }[] | null;
  const cidade = Array.isArray(relacao) ? relacao[0]?.nome : relacao?.nome;
  const linhas = [
    ["Categoria", s.categoria_sugerida],
    ["Quantidade", s.quantidade ? `${s.quantidade} ${s.quantidade_unidade ?? ""}`.trim() : null],
    [
      "Orçamento",
      s.orcamento_max != null
        ? `${s.orcamento_min != null ? `${reais.format(s.orcamento_min)} a ` : "Até "}${reais.format(s.orcamento_max)}`
        : s.orcamento_min != null
          ? `A partir de ${reais.format(s.orcamento_min)}`
          : null,
    ],
    ["Prazo", s.prazo],
    ["Local", cidade ?? detalhes.localizacao_informada ?? null],
  ].filter((l): l is [string, string] => Boolean(l[1]));

  return (
    <article className="rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <p className="inline-block rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
        {ROTULO_STATUS[s.status as keyof typeof ROTULO_STATUS] ?? s.status}
      </p>
      <h1 className="mt-3 text-2xl font-extrabold tracking-tight">{s.resumo}</h1>

      <dl className="mt-5 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">{rotulo}</dt>
            <dd className="mt-0.5">{valor}</dd>
          </div>
        ))}
      </dl>

      {!!detalhes.detalhes_tecnicos?.length && (
        <ul className="mt-4 list-disc space-y-0.5 pl-5">
          {detalhes.detalhes_tecnicos.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}

      <div className="mt-5 rounded-2xl bg-surface-muted p-4 text-sm">
        <p className="font-semibold">Você escreveu</p>
        <p className="mt-1 whitespace-pre-line text-muted">{s.descricao_original}</p>
      </div>

      <p className="mt-5 text-sm text-muted">
        Seu pedido está registrado. Ele será enviado aos fornecedores compatíveis assim que o cadastro de fornecedores
        for aberto na sua região. As propostas aparecerão aqui.
      </p>
    </article>
  );
}

export default function SolicitacaoPage(props: PageProps<"/solicitacoes/[id]">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6">
        <Link href="/solicitacoes" className="text-sm text-primary hover:underline">
          ← Minhas solicitações
        </Link>
        <div className="mt-4">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Detalhe params={props.params} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

import { BadgeCheck, Clock, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { documentoMascarado } from "@/lib/fornecedores/documento";
import { fornecedorDaConta, type FornecedorDaConta } from "@/lib/fornecedores/dados";
import { ROTULO_SITUACAO } from "@/lib/fornecedores/schema";
import { telefoneFormatado } from "@/lib/propostas/formato";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Área do fornecedor" };

const AVISO: Record<FornecedorDaConta["status"], string> = {
  em_analise:
    "Recebemos seu cadastro. Nossa equipe vai conferir seus dados e avisar por e-mail. Enquanto isso, você ainda não recebe pedidos.",
  aprovado: "Seu cadastro está aprovado. Você recebe os pedidos da sua cidade nas categorias que escolheu.",
  recusado: "Seu cadastro não foi aprovado.",
  suspenso: "Seu cadastro está suspenso e não recebe pedidos no momento.",
};

function Situacao({ f }: { f: FornecedorDaConta }) {
  const Icone = f.status === "aprovado" ? BadgeCheck : f.status === "em_analise" ? Clock : ShieldAlert;
  const cor = f.status === "aprovado" ? "text-accent bg-accent-soft" : f.status === "em_analise" ? "text-primary bg-surface-muted" : "text-danger bg-danger-soft";
  return (
    <div className={`flex items-start gap-3 rounded-2xl p-4 ${cor}`}>
      <Icone className="mt-0.5 h-5 w-5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-semibold">{ROTULO_SITUACAO[f.status]}</p>
        <p className="mt-0.5 text-sm text-foreground">
          {AVISO[f.status]}
          {f.motivoStatus && ` Motivo: ${f.motivoStatus}`}
        </p>
      </div>
    </div>
  );
}

async function Conteudo() {
  const supabase = await criarClienteServidor();
  if (!supabase) return <p className="text-muted">A área do fornecedor ainda não está configurada neste ambiente.</p>;
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) redirect("/entrar?destino=/fornecedor");

  let f: FornecedorDaConta | null;
  try {
    f = await fornecedorDaConta(supabase, usuarioId);
  } catch (erro) {
    console.error("[fornecedor] falha ao carregar", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar seu cadastro agora.
      </p>
    );
  }

  if (!f) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">Você ainda não tem cadastro de fornecedor.</p>
        <p className="mt-1 text-sm text-muted">Cadastre seus serviços para receber pedidos de clientes da sua cidade, em qualquer lugar do Brasil.</p>
        <Link
          href="/fornecedor/cadastro"
          className="mt-4 inline-block rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-foreground hover:bg-cta-hover"
        >
          Fazer meu cadastro
        </Link>
      </div>
    );
  }

  const linhas: [string, string][] = [
    [f.pessoa === "juridica" ? "CNPJ" : "CPF", documentoMascarado(f.documento)],
    ["Telefone", telefoneFormatado(f.telefone)],
    ...(f.emailContato ? [["E-mail de contato", f.emailContato] as [string, string]] : []),
    ["Atende em", f.areas.map((a) => `${a.cidade} - ${a.uf}, até ${a.raioKm} km`).join("; ")],
    ["Urgências no mesmo dia", f.atendeEmergencia ? "Sim" : "Não"],
  ];

  return (
    <article className="space-y-5 rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <h2 className="text-xl font-extrabold tracking-tight">{f.nomePublico}</h2>
      <Situacao f={f} />
      {f.status === "aprovado" && (
        <Link
          href="/fornecedor/oportunidades"
          className="inline-block rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-foreground hover:bg-cta-hover"
        >
          Ver pedidos para orçar
        </Link>
      )}
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">{rotulo}</dt>
            <dd className="mt-0.5">{valor}</dd>
          </div>
        ))}
      </dl>
      <div>
        <p className="text-xs font-medium uppercase tracking-wide text-muted">Categorias</p>
        <ul className="mt-1.5 flex flex-wrap gap-2">
          {f.categorias.map((c) => (
            <li key={c} className="rounded-full bg-surface-muted px-3 py-1 text-sm">
              {c}
            </li>
          ))}
        </ul>
      </div>
      {f.descricao && <p className="whitespace-pre-line text-sm text-muted">{f.descricao}</p>}
    </article>
  );
}

export default function FornecedorPage() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <h1 className="text-2xl font-extrabold tracking-tight">Área do fornecedor</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Conteudo />
          </Suspense>
        </div>
      </main>
    </>
  );
}

import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { painelFornecedores, type CadastroParaAnalise } from "@/lib/equipe/dados";
import { FILTROS_FORNECEDOR, lerFiltro } from "@/lib/equipe/schema";
import { documentoFormatado } from "@/lib/fornecedores/documento";
import { ROTULO_SITUACAO } from "@/lib/fornecedores/schema";
import { dataCurta, telefoneFormatado } from "@/lib/propostas/formato";
import { AcoesFornecedor } from "../acoes";
import { Abas, acessoEquipe } from "../acesso";

export const metadata: Metadata = { title: "Cadastros de fornecedores" };

const COR: Record<CadastroParaAnalise["status"], string> = {
  em_analise: "bg-surface-muted text-primary",
  aprovado: "bg-accent-soft text-accent",
  recusado: "bg-danger-soft text-danger",
  suspenso: "bg-danger-soft text-danger",
};

function Cadastro({ f }: { f: CadastroParaAnalise }) {
  const linhas: [string, string][] = [
    [f.pessoa === "juridica" ? "CNPJ" : "CPF", documentoFormatado(f.documento)],
    ["Telefone", telefoneFormatado(f.telefone)],
    ["E-mail da conta", f.email_conta ?? "—"],
    ...(f.email_contato && f.email_contato !== f.email_conta
      ? [["E-mail de contato", f.email_contato] as [string, string]]
      : []),
    ["Atende em", f.areas.join("; ") || "—"],
    ["Urgências no mesmo dia", f.atende_emergencia ? "Sim" : "Não"],
  ];
  return (
    <li className="space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold">{f.nome_publico}</h2>
          <p className="text-sm text-muted">
            {f.pessoa === "juridica" ? "Empresa" : "Pessoa física"} · cadastrado em{" "}
            {dataCurta.format(new Date(f.criado_em))}
            {f.analisado_em && ` · analisado em ${dataCurta.format(new Date(f.analisado_em))}`}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR[f.status]}`}>
          {ROTULO_SITUACAO[f.status]}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {linhas.map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">{rotulo}</dt>
            <dd className="mt-0.5 break-words">{valor}</dd>
          </div>
        ))}
      </dl>
      <ul className="flex flex-wrap gap-2" aria-label="Categorias">
        {f.categorias.map((c) => (
          <li key={c} className="rounded-full bg-surface-muted px-3 py-1 text-sm">
            {c}
          </li>
        ))}
      </ul>
      {f.descricao && <p className="whitespace-pre-line text-sm text-muted">{f.descricao}</p>}
      {f.motivo_status && (
        <p className="rounded-xl bg-surface-muted p-3 text-sm">
          <strong>Motivo registrado:</strong> {f.motivo_status}
        </p>
      )}
      <AcoesFornecedor fornecedorId={f.id} nome={f.nome_publico} status={f.status} />
    </li>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/equipe/fornecedores">["searchParams"] }) {
  const filtro = lerFiltro(FILTROS_FORNECEDOR, (await searchParams).situacao);
  const acesso = await acessoEquipe("/equipe/fornecedores");
  if ("aviso" in acesso) return acesso.aviso;

  let lista: CadastroParaAnalise[];
  try {
    lista = await painelFornecedores(acesso.supabase, filtro === "todos" ? null : filtro);
  } catch (erro) {
    console.error("[equipe] falha ao listar fornecedores", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar os cadastros agora.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <Abas base="/equipe/fornecedores" filtros={FILTROS_FORNECEDOR} atual={filtro} />
      {lista.length ? (
        <ul className="space-y-4">
          {lista.map((f) => (
            <Cadastro key={f.id} f={f} />
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-muted">
          {filtro === "em_analise" ? "Nenhum cadastro esperando análise." : "Nenhum cadastro nesta situação."}
        </p>
      )}
    </div>
  );
}

export default function FornecedoresEquipePage(props: PageProps<"/equipe/fornecedores">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link href="/equipe" className="text-sm text-primary hover:underline">
          ← Painel da equipe
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Cadastros de fornecedores</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista searchParams={props.searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

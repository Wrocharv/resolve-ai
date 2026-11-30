import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { painelTaxas, type TaxaDoPainel } from "@/lib/equipe/dados";
import { FILTROS_TAXA, lerFiltro, ROTULO_TAXA } from "@/lib/equipe/schema";
import { dataCurta, reais, telefoneFormatado } from "@/lib/propostas/formato";
import { AcoesTaxa } from "../acoes";
import { Abas, acessoEquipe } from "../acesso";

export const metadata: Metadata = { title: "Taxas por cliente fechado" };

const COR: Record<TaxaDoPainel["status"], string> = {
  pendente: "bg-surface-muted text-primary",
  paga: "bg-accent-soft text-accent",
  dispensada: "bg-surface-muted text-muted",
  estornada: "bg-danger-soft text-danger",
};

function Taxa({ t, podeAlterar }: { t: TaxaDoPainel; podeAlterar: boolean }) {
  const valor = reais.format(t.valor);
  return (
    <li className="space-y-3 rounded-3xl border border-border bg-surface p-5 shadow-sm">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-2xl font-extrabold tracking-tight">{valor}</p>
          <p className="text-sm text-muted">
            Cliente fechado em {dataCurta.format(new Date(t.criada_em))}
            {t.pago_em && ` · pago em ${dataCurta.format(new Date(t.pago_em))}`}
          </p>
        </div>
        <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR[t.status]}`}>
          {ROTULO_TAXA[t.status]}
        </span>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">Fornecedor</dt>
          <dd className="mt-0.5">
            {t.fornecedor_nome}
            <br />
            <span className="text-sm text-muted">
              {telefoneFormatado(t.fornecedor_telefone)}
              {t.fornecedor_email && ` · ${t.fornecedor_email}`}
            </span>
          </dd>
        </div>
        <div>
          <dt className="text-xs font-medium uppercase tracking-wide text-muted">Pedido</dt>
          <dd className="mt-0.5">
            {t.pedido_resumo}
            <br />
            <span className="text-sm text-muted">
              {[t.categoria, `proposta de ${reais.format(t.proposta_valor)}`].filter(Boolean).join(" · ")}
            </span>
          </dd>
        </div>
        {t.referencia_pagamento && (
          <div className="sm:col-span-2">
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">Referência / observação</dt>
            <dd className="mt-0.5 break-words">{t.referencia_pagamento}</dd>
          </div>
        )}
      </dl>
      {podeAlterar && <AcoesTaxa taxaId={t.id} status={t.status} valor={valor} />}
    </li>
  );
}

async function Lista({ searchParams }: { searchParams: PageProps<"/equipe/taxas">["searchParams"] }) {
  const filtro = lerFiltro(FILTROS_TAXA, (await searchParams).situacao);
  const acesso = await acessoEquipe("/equipe/taxas");
  if ("aviso" in acesso) return acesso.aviso;

  let lista: TaxaDoPainel[];
  try {
    lista = await painelTaxas(acesso.supabase, filtro === "todas" ? null : filtro);
  } catch (erro) {
    console.error("[equipe] falha ao listar taxas", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar as taxas agora.
      </p>
    );
  }

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        O pagamento online ainda não existe. Combine o pagamento com o fornecedor e marque aqui quando o dinheiro cair;
        o telefone dele é liberado ao cliente na hora.
        {acesso.papel !== "admin" && " Só administradores alteram taxas."}
      </p>
      <Abas base="/equipe/taxas" filtros={FILTROS_TAXA} atual={filtro} />
      {lista.length ? (
        <ul className="space-y-4">
          {lista.map((t) => (
            <Taxa key={t.id} t={t} podeAlterar={acesso.papel === "admin"} />
          ))}
        </ul>
      ) : (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-muted">
          {filtro === "pendente" ? "Nenhuma taxa pendente." : "Nenhuma taxa nesta situação."}
        </p>
      )}
    </div>
  );
}

export default function TaxasEquipePage(props: PageProps<"/equipe/taxas">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link href="/equipe" className="text-sm text-primary hover:underline">
          ← Painel da equipe
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Taxas por cliente fechado</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista searchParams={props.searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

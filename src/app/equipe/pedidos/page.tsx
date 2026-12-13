import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import {
  FILTROS_PEDIDO,
  lerFiltroPedido,
  motivoParaNaoApagar,
  passaNoFiltro,
  ROTULO_SITUACAO,
} from "@/lib/equipe/pedidos";
import { type PedidoDaEquipe, pedidosDaEquipe } from "@/lib/equipe/pedidos-dados";
import { dataCurta, telefoneFormatado } from "@/lib/propostas/formato";
import { Abas, acessoEquipe } from "../acesso";
import { AcoesPedido } from "./acoes-pedido";

export const metadata: Metadata = { title: "Pedidos" };

const COR: Record<PedidoDaEquipe["situacao"], string> = {
  aberto: "bg-accent-soft text-accent",
  resolvido: "bg-surface-muted text-foreground",
  apagado: "bg-danger-soft text-danger",
  cancelado: "bg-surface-muted text-muted",
  rascunho: "bg-surface-muted text-muted",
};

async function Lista({ searchParams }: { searchParams: Promise<{ situacao?: string | string[] }> }) {
  const { situacao } = await searchParams;
  const filtro = lerFiltroPedido(situacao);
  const acesso = await acessoEquipe(`/equipe/pedidos?situacao=${filtro}`);
  if ("aviso" in acesso) return acesso.aviso;

  let todos: PedidoDaEquipe[];
  try {
    todos = await pedidosDaEquipe();
  } catch (erro) {
    console.error("[equipe] falha ao listar pedidos", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar os pedidos agora.
      </p>
    );
  }
  const lista = todos.filter((p) => passaNoFiltro(p.situacao, filtro));
  const admin = acesso.papel === "admin";

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Marque como <strong>atendido / resolvido</strong> o pedido que já foi resolvido.{" "}
        {admin
          ? "Apagar tira o pedido do painel e dos fornecedores, mas guarda tudo: ele fica em Apagados e dá para restaurar."
          : "Só administradores apagam pedidos."}
      </p>
      <Abas base="/equipe/pedidos" filtros={FILTROS_PEDIDO} atual={filtro} />
      {!lista.length && (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-muted">Nenhum pedido aqui.</p>
      )}
      <ul className="space-y-3">
        {lista.map((p) => (
          <li key={p.id} className="space-y-3 rounded-3xl border border-border bg-surface p-5 shadow-sm">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="font-bold">{p.resumo}</p>
                <p className="text-sm text-muted">
                  {[p.categoria, p.local, `feito em ${dataCurta.format(new Date(p.criado_em))}`].filter(Boolean).join(" · ")}
                </p>
              </div>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${COR[p.situacao]}`}>
                {ROTULO_SITUACAO[p.situacao]}
              </span>
            </div>
            <p className="line-clamp-2 text-sm">
              <span className="text-muted">O cliente escreveu: </span>
              {p.descricao}
            </p>
            <p className="text-sm">
              Cliente: {p.cliente_nome ?? "sem nome"}
              {p.cliente_telefone && ` · ${telefoneFormatado(p.cliente_telefone)}`} · {p.propostas}{" "}
              {p.propostas === 1 ? "proposta" : "propostas"}
              {p.taxas > 0 && ` · ${p.taxas} ${p.taxas === 1 ? "taxa" : "taxas"}`}
            </p>
            {p.situacao === "apagado" && (
              <p className="text-xs text-muted">
                Apagado {p.apagado_em && `em ${dataCurta.format(new Date(p.apagado_em))}`}
                {p.apagado_motivo && ` · motivo: ${p.apagado_motivo}`}
              </p>
            )}
            {p.situacao === "resolvido" && p.resolvido_em && (
              <p className="text-xs text-muted">Resolvido em {dataCurta.format(new Date(p.resolvido_em))}</p>
            )}
            <Link href={`/solicitacoes/${p.id}`} className="inline-block text-sm font-semibold text-primary hover:underline">
              Abrir o pedido →
            </Link>
            <AcoesPedido
              pedidoId={p.id}
              resumo={p.resumo}
              situacao={p.situacao}
              admin={admin}
              bloqueioApagar={motivoParaNaoApagar({
                status: p.status,
                detalhes: p.situacao === "apagado" ? { arquivo: {} } : {},
                propostasAceitas: p.propostas_aceitas,
                taxas: p.taxas,
              })}
            />
          </li>
        ))}
      </ul>
    </div>
  );
}

export default function PedidosEquipePage(props: PageProps<"/equipe/pedidos">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6">
        <Link href="/equipe" className="text-sm text-primary hover:underline">
          ← Painel da equipe
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Pedidos</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista searchParams={props.searchParams} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

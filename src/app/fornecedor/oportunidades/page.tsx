import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { URGENCIA } from "@/lib/demanda-format";
import { minhasOportunidades, type Oportunidade } from "@/lib/propostas/dados";
import { dataCurta, reais } from "@/lib/propostas/formato";
import { ROTULO_OPORTUNIDADE } from "@/lib/propostas/schema";
import { criarClienteServidor } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Pedidos para orçar" };

async function Lista() {
  const supabase = await criarClienteServidor();
  if (!supabase) return <p className="text-muted">As oportunidades ainda não estão configuradas neste ambiente.</p>;
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) redirect("/entrar?destino=/fornecedor/oportunidades");

  let lista: Oportunidade[];
  try {
    lista = await minhasOportunidades(supabase);
  } catch (erro) {
    console.error("[oportunidades] falha ao listar", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar os pedidos agora.
      </p>
    );
  }

  // Pedido que fechou sem o fornecedor ter mandado proposta (ex.: apagado pela equipe por ser teste) não precisa
  // ficar na lista como "Encerrada": só confunde. Com proposta enviada, continua aparecendo.
  lista = lista.filter((o) => o.pedido_aberto || o.proposta_id != null || o.status === "respondida");

  if (!lista.length) {
    return (
      <div className="rounded-3xl border border-dashed border-border p-8 text-center">
        <p className="font-semibold">Nenhum pedido para você ainda.</p>
        <p className="mt-1 text-sm text-muted">
          Os pedidos aparecem aqui quando um cliente da sua cidade pede algo nas categorias do seu cadastro aprovado.
        </p>
      </div>
    );
  }

  return (
    <ul className="divide-y divide-border rounded-3xl border border-border bg-surface">
      {lista.map((o) => (
        <li key={o.id}>
          <Link href={`/fornecedor/oportunidades/${o.id}`} className="block px-5 py-4 hover:bg-surface-muted">
            <div className="flex items-start justify-between gap-3">
              <p className="font-semibold">{o.resumo}</p>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  o.status === "nova" && o.pedido_aberto ? "bg-accent-soft text-accent" : "bg-surface-muted text-muted"
                }`}
              >
                {o.pedido_aberto || o.status === "respondida" ? ROTULO_OPORTUNIDADE[o.status] : "Encerrada"}
              </span>
            </div>
            <p className="mt-1 text-sm text-muted">
              {[
                o.categoria,
                o.cidade,
                o.urgencia ? URGENCIA[o.urgencia] : null,
                dataCurta.format(new Date(o.criada_em)),
              ]
                .filter(Boolean)
                .join(" · ")}
              {o.proposta_valor != null && ` · Sua proposta: ${reais.format(o.proposta_valor)}`}
            </p>
          </Link>
        </li>
      ))}
    </ul>
  );
}

export default function OportunidadesPage() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link href="/fornecedor" className="text-sm text-primary hover:underline">
          ← Área do fornecedor
        </Link>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Pedidos para orçar</h1>
        <p className="mt-2 text-muted">
          Para proteger os clientes, você vê o que foi pedido e a cidade, sem nome nem contato. Se o cliente escolher
          sua proposta, ele recebe seu telefone para combinar o serviço.
        </p>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista />
          </Suspense>
        </div>
      </main>
    </>
  );
}

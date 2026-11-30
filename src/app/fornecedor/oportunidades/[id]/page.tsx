import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { minhasOportunidades, type Oportunidade } from "@/lib/propostas/dados";
import { dataCurta, linhasDoPedido, reais } from "@/lib/propostas/formato";
import { ROTULO_PROPOSTA, textoPrazo } from "@/lib/propostas/schema";
import { criarClienteServidor } from "@/lib/supabase/server";
import { retirarProposta } from "../actions";
import { FormularioProposta } from "./formulario";

export const metadata: Metadata = { title: "Pedido para orçar" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function PropostaEnviada({ o }: { o: Oportunidade }) {
  const editavel = o.proposta_status === "enviada" && o.pedido_aberto;
  return (
    <div className="space-y-3">
      <div className="rounded-2xl bg-surface-muted p-4 text-sm">
        <p className="font-semibold">
          Sua proposta: {reais.format(o.proposta_valor!)} · {textoPrazo(o.proposta_prazo_dias!)}
        </p>
        <p className="mt-1 text-muted">
          {ROTULO_PROPOSTA[o.proposta_status!]}
          {o.proposta_validade && ` · válida até ${dataCurta.format(new Date(`${o.proposta_validade}T12:00:00`))}`}
        </p>
        {o.proposta_status === "aceita" &&
          (o.taxa_status === "pendente" ? (
            <p className="mt-2">
              O cliente escolheu sua proposta. Seu telefone é liberado para ele depois do pagamento da taxa de{" "}
              {reais.format(Number(o.taxa_valor))}. O pagamento online ainda não está disponível; a equipe Resolve Aqui combina o pagamento com você.
            </p>
          ) : (
            <p className="mt-2">O cliente escolheu sua proposta e recebeu seu telefone para combinar o serviço.</p>
          ))}
      </div>
      {editavel && (
        <>
          <p className="text-sm font-medium">Quer ajustar? Envie de novo com os novos valores.</p>
          <FormularioProposta
            oportunidadeId={o.id}
            iniciais={{
              valor: String(o.proposta_valor).replace(".", ","),
              prazoDias: String(o.proposta_prazo_dias),
              descricao: o.proposta_descricao ?? "",
              condicoes: o.proposta_condicoes ?? "",
            }}
          />
          <form action={retirarProposta}>
            <input type="hidden" name="propostaId" value={o.proposta_id!} />
            <input type="hidden" name="oportunidadeId" value={o.id} />
            <button type="submit" className="text-sm text-danger hover:underline">
              Retirar minha proposta (não dá para desfazer)
            </button>
          </form>
        </>
      )}
    </div>
  );
}

async function Detalhe({ params }: { params: PageProps<"/fornecedor/oportunidades/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();
  const supabase = await criarClienteServidor();
  if (!supabase) notFound();
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) redirect(`/entrar?destino=/fornecedor/oportunidades/${id}`);

  let o: Oportunidade | undefined;
  try {
    o = (await minhasOportunidades(supabase)).find((x) => x.id === id);
  } catch (erro) {
    console.error("[oportunidade] falha ao carregar", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar o pedido agora.
      </p>
    );
  }
  if (!o) notFound();
  if (o.status === "nova") {
    const { error } = await supabase.rpc("marcar_oportunidade_vista", {
      p_oportunidade: id,
    });
    if (error) console.error("[oportunidade] falha ao marcar vista", error.message);
  }

  return (
    <article className="space-y-5 rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">
      <div>
        <p className="text-xs text-muted">Recebido em {dataCurta.format(new Date(o.criada_em))}</p>
        <h1 className="mt-1 text-2xl font-extrabold tracking-tight">{o.resumo}</h1>
      </div>
      <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {linhasDoPedido(o).map(([rotulo, valor]) => (
          <div key={rotulo}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">{rotulo}</dt>
            <dd className="mt-0.5">{valor}</dd>
          </div>
        ))}
      </dl>
      {!!o.detalhes_tecnicos?.length && (
        <ul className="list-disc space-y-0.5 pl-5">
          {o.detalhes_tecnicos.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      )}

      <section className="border-t border-border pt-5">
        <h2 className="text-lg font-bold">Sua proposta</h2>
        <div className="mt-3">
          {o.proposta_id && o.proposta_status !== "retirada" ? (
            <PropostaEnviada o={o} />
          ) : !o.pedido_aberto ? (
            <p className="text-muted">Este pedido não recebe mais propostas.</p>
          ) : o.proposta_status === "retirada" ? (
            <p className="text-muted">Você retirou sua proposta para este pedido.</p>
          ) : (
            <FormularioProposta oportunidadeId={o.id} />
          )}
        </div>
      </section>
    </article>
  );
}

export default function OportunidadePage(props: PageProps<"/fornecedor/oportunidades/[id]">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link href="/fornecedor/oportunidades" className="text-sm text-primary hover:underline">
          ← Pedidos para orçar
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

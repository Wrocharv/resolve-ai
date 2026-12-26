import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { etapaParaCliente, fichaAtendimento } from "@/lib/atendimento/dados";
import { resumoConvites } from "@/lib/convites/dados";
import { papelNaEquipe } from "@/lib/equipe/dados";
import type { StatusPedido } from "@/lib/equipe/pedidos";
import { propostasDaSolicitacao } from "@/lib/propostas/dados";
import { dataCurta, linkWhatsApp, reais, telefoneFormatado } from "@/lib/propostas/formato";
import { destaques, ROTULO_PROPOSTA, textoPrazo } from "@/lib/propostas/schema";
import { cidadeDoLocal, cidadeForaDaArea, type CidadeInformada } from "@/lib/solicitacoes/local";
import { ROTULO_STATUS } from "@/lib/solicitacoes/rotulos";
import { criarClienteServidor } from "@/lib/supabase/server";
import { BotaoAceitar } from "./aceitar";
import { AdminPedido } from "./admin-pedido";
import { MeuContato } from "./meu-contato";
import { PainelAtendimento } from "./painel-atendimento";

export const metadata: Metadata = { title: "Solicitação" };

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function Detalhe({ params }: { params: PageProps<"/solicitacoes/[id]">["params"] }) {
  const { id } = await params;
  if (!UUID.test(id)) notFound();

  const supabase = await criarClienteServidor();
  if (!supabase) notFound();
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) redirect(`/entrar?destino=/solicitacoes/${id}`);

  // A RLS garante que só a organização dona enxerga a solicitação.
  const { data: s } = await supabase
    .from("requests")
    .select(
      "id, criado_por, resumo, descricao_original, status, categoria_sugerida, urgencia, quantidade, quantidade_unidade, orcamento_min, orcamento_max, prazo, modalidade, detalhes, created_at, cities(nome)",
    )
    .eq("id", id)
    .maybeSingle();
  if (!s) notFound();

  const aberto = s.status === "publicada" || s.status === "em_negociacao";
  const [daEquipe, etapa, perfil, atendidas] = await Promise.all([
    papelNaEquipe(supabase, usuarioId).catch(() => null),
    etapaParaCliente(supabase, s.id).catch((erro) => {
      console.error("[solicitacao] falha ao carregar a etapa", erro);
      return null;
    }),
    s.criado_por === usuarioId
      ? supabase.from("profiles").select("nome, telefone").eq("id", usuarioId).maybeSingle().then((r) => r.data)
      : null,
    supabase
      .from("cities")
      .select("nome")
      .eq("ativa", true)
      .then((r) => (r.data ?? []).map((c: { nome: string }) => c.nome)),
  ]);
  const ficha = daEquipe
    ? await fichaAtendimento(supabase, s.id).catch((erro) => {
        console.error("[solicitacao] falha ao carregar o atendimento", erro);
        return null;
      })
    : null;

  const detalhes = (s.detalhes ?? {}) as {
    localizacao_informada?: string | null;
    detalhes_tecnicos?: string[];
    referencia_preco?: { minimo: number; maximo: number; observacao?: string } | null;
  };
  const relacao = s.cities as unknown as { nome: string } | { nome: string }[] | null;
  const cidade = Array.isArray(relacao) ? relacao[0]?.nome : relacao?.nome;
  // Pedido antigo, gravado sem cidade: mostra a cidade que o cliente escreveu, nunca outra.
  const foraDaArea = cidadeForaDaArea(cidade, detalhes.localizacao_informada, atendidas);
  const cidadePedido = cidade ?? cidadeDoLocal(detalhes.localizacao_informada)?.nome ?? null;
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
      <EtapaDoPedido etapa={etapa} />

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

      <ReferenciaPreco referencia={detalhes.referencia_preco ?? null} />

      {perfil && !perfil.telefone && aberto && <MeuContato pedidoId={s.id} nome={perfil.nome} />}

      {ficha && (
        <PainelAtendimento
          pedidoId={s.id}
          resumo={s.resumo}
          linkPedido={`${await origem()}/solicitacoes/${s.id}`}
          ficha={ficha}
        />
      )}

      {daEquipe === "admin" && (
        <AdminPedido
          supabase={supabase}
          pedido={{ id: s.id, resumo: s.resumo, status: s.status as StatusPedido, detalhes: s.detalhes }}
        />
      )}

      <Propostas
        supabase={supabase}
        solicitacaoId={s.id}
        status={s.status}
        cidade={cidadePedido}
        foraDaArea={foraDaArea}
      />
    </article>
  );
}

async function origem() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

/** O que o cliente vê do atendimento: em que etapa está o pedido. */
function EtapaDoPedido({ etapa }: { etapa: Awaited<ReturnType<typeof etapaParaCliente>> }) {
  if (!etapa) return null;
  const texto = {
    aguardando: null,
    perdido: null,
    negociando: "Nossa equipe está cuidando do seu pedido e fala com você pelo WhatsApp.",
    fechado: `Pedido fechado${etapa.valor_fechado != null ? ` por ${reais.format(etapa.valor_fechado)}` : ""}. Estamos chamando o entregador.`,
    em_entrega: `Seu pedido saiu para entrega${etapa.entregador ? ` com ${etapa.entregador}` : ""}.`,
    entregue: "Pedido entregue. Obrigado por usar o Resolve Aqui!",
  }[etapa.etapa];
  if (!texto) return null;
  return (
    <p role="status" className="mt-3 rounded-2xl bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground">
      {texto}
    </p>
  );
}

function ReferenciaPreco({ referencia }: { referencia: { minimo: number; maximo: number; observacao?: string } | null }) {
  if (!referencia) return null;
  return (
    <div className="mt-5 rounded-2xl border border-border p-4 text-sm">
      <p className="font-semibold">Preço de referência</p>
      <p className="mt-1 text-lg font-bold">
        {reais.format(referencia.minimo)} a {reais.format(referencia.maximo)}
      </p>
      <p className="mt-1 text-muted">
        {referencia.observacao ? `${referencia.observacao} ` : ""}É uma estimativa da IA para você ter uma noção, não é um
        orçamento. O preço de verdade vem nas propostas.
      </p>
    </div>
  );
}

async function Convites({
  supabase,
  solicitacaoId,
  cidade,
}: {
  supabase: Cliente;
  solicitacaoId: string;
  cidade: string | null;
}) {
  let resumo: Awaited<ReturnType<typeof resumoConvites>>;
  try {
    resumo = await resumoConvites(supabase, solicitacaoId);
  } catch (erro) {
    console.error("[solicitacao] falha ao carregar convites", erro);
    return null;
  }
  if (!resumo?.buscado || resumo.encontrados === 0) return null;

  // Quem é da equipe vê o atalho para a lista com nomes e botões do WhatsApp; o cliente vê só os números.
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  const daEquipe = usuarioId ? await papelNaEquipe(supabase, usuarioId).catch(() => null) : null;

  return (
    <div className="mt-2 rounded-xl bg-surface-muted p-3 text-sm">
      <p>
      Encontramos {resumo.encontrados} {resumo.encontrados === 1 ? "prestador" : "prestadores"}{" "}
      {cidade ? `em ${cidade}` : "em sua região"} que podem resolver.{" "}
      {resumo.convidados > 0
        ? `Já ${resumo.convidados === 1 ? "chamamos 1" : `chamamos ${resumo.convidados}`} e estamos aguardando as propostas.`
        : "Estamos chamando agora."}
      </p>
      {daEquipe && (
        <Link
          href={`/equipe/convites?pedido=${solicitacaoId}`}
          className="mt-3 inline-flex rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary-hover"
        >
          Equipe: ver os prestadores e convidar
        </Link>
      )}
    </div>
  );
}

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

async function Propostas({
  supabase,
  solicitacaoId,
  status,
  cidade,
  foraDaArea,
}: {
  supabase: Cliente;
  solicitacaoId: string;
  status: string;
  cidade: string | null;
  foraDaArea: CidadeInformada | null;
}) {
  let dados: Awaited<ReturnType<typeof propostasDaSolicitacao>>;
  try {
    dados = await propostasDaSolicitacao(supabase, solicitacaoId);
  } catch (erro) {
    console.error("[solicitacao] falha ao carregar propostas", erro);
    return (
      <p role="alert" className="mt-5 text-danger">
        Não foi possível carregar as propostas agora.
      </p>
    );
  }
  const { propostas, avisados } = dados;
  const aberto = status === "publicada" || status === "em_negociacao";
  const marcas = destaques(propostas);
  const hoje = new Date().toISOString().slice(0, 10);

  return (
    <section className="mt-6 border-t border-border pt-5">
      <h2 className="text-lg font-bold">Propostas</h2>
      {foraDaArea && !propostas.length && (
        <p role="status" className="mt-2 rounded-xl border border-border p-3 text-sm">
          <strong>Ainda não temos fornecedores em {foraDaArea.nome}.</strong>{" "}
          Seu pedido fica registrado e a nossa equipe vai procurar quem atenda em {foraDaArea.nome}.
        </p>
      )}
      {aberto && <Convites supabase={supabase} solicitacaoId={solicitacaoId} cidade={cidade} />}
      {!propostas.length && !(foraDaArea && avisados === 0) && (
        <p className="mt-2 text-sm text-muted">
          {avisados === 0
            ? "Ainda não há fornecedor aprovado para esta categoria na sua cidade. Seu pedido fica registrado e vai para os novos fornecedores aprovados nos próximos 30 dias."
            : `Seu pedido foi enviado para ${avisados} ${avisados === 1 ? "fornecedor" : "fornecedores"}. As propostas aparecem aqui assim que chegarem.`}
        </p>
      )}
      {!!propostas.length && (
        <>
          <p className="mt-1 text-sm text-muted">
            {propostas.length} de {avisados} {avisados === 1 ? "fornecedor respondeu" : "fornecedores responderam"}.
            Ordenadas do menor para o maior preço.
          </p>
          <ul className="mt-4 space-y-3">
            {propostas.map((p) => (
              <li
                key={p.id}
                className={`rounded-2xl border p-4 ${p.status === "aceita" ? "border-primary bg-surface-muted" : "border-border"}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <p className="font-semibold">{p.fornecedor_nome}</p>
                    <p className="text-xs text-muted">
                      {p.fornecedor_pessoa === "juridica" ? "Empresa" : "Profissional"} · na plataforma desde{" "}
                      {dataCurta.format(new Date(p.fornecedor_desde))}
                      {p.fornecedor_atende_emergencia && " · atende urgências"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xl font-extrabold">{reais.format(Number(p.valor))}</p>
                    <p className="text-sm text-muted">{textoPrazo(p.prazo_dias)}</p>
                  </div>
                </div>
                {!!marcas.get(p.id)?.length && (
                  <p className="mt-2 flex flex-wrap gap-1.5">
                    {marcas.get(p.id)!.map((m) => (
                      <span
                        key={m}
                        className="rounded-full bg-accent-soft px-2 py-0.5 text-xs font-semibold text-accent"
                      >
                        {m}
                      </span>
                    ))}
                  </p>
                )}
                <p className="mt-2 whitespace-pre-line text-sm">{p.descricao}</p>
                {p.condicoes_pagamento && <p className="mt-1 text-sm text-muted">Pagamento: {p.condicoes_pagamento}</p>}
                <p className="mt-1 text-xs text-muted">
                  {ROTULO_PROPOSTA[p.status] === ROTULO_PROPOSTA.enviada
                    ? `Válida até ${dataCurta.format(new Date(`${p.validade}T12:00:00`))}`
                    : ROTULO_PROPOSTA[p.status]}
                </p>
                {p.status === "aceita" && !p.contato_liberado && (
                  <p className="mt-3 rounded-xl bg-surface p-3 text-sm">
                    Você escolheu {p.fornecedor_nome}. A escolha já aparece na área do fornecedor, e o telefone dele aparece
                    aqui assim que o contato for liberado.
                  </p>
                )}
                {p.status === "aceita" && p.fornecedor_telefone && (
                  <div className="mt-3 rounded-xl bg-surface p-3 text-sm">
                    <p className="font-semibold">Combine o serviço com {p.fornecedor_nome}</p>
                    <p className="mt-1">
                      Telefone: {telefoneFormatado(p.fornecedor_telefone)} ·{" "}
                      <a
                        href={linkWhatsApp(p.fornecedor_telefone)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-primary underline"
                      >
                        Abrir no WhatsApp
                      </a>
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      Nesta fase o pagamento é combinado direto com o fornecedor. A plataforma não intermedeia o
                      pagamento.
                    </p>
                  </div>
                )}
                {aberto && p.status === "enviada" && p.validade >= hoje && (
                  <div className="mt-3">
                    <BotaoAceitar propostaId={p.id} solicitacaoId={solicitacaoId} fornecedor={p.fornecedor_nome} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

export default function SolicitacaoPage(props: PageProps<"/solicitacoes/[id]">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href="/solicitacoes" className="text-sm text-primary hover:underline">
            ← Minhas solicitações
          </Link>
          <Link href="/" className="rounded-full bg-cta px-4 py-2 text-sm font-semibold text-cta-foreground hover:bg-cta-hover">
            + Novo pedido
          </Link>
        </div>
        <div className="mt-4">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Detalhe params={props.params} />
          </Suspense>
        </div>
      </main>
    </>
  );
}

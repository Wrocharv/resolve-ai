import { Star } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { painelConvites, prestadoresDosPedidos, type PedidoParaConvidar, type PrestadorDaLista } from "@/lib/convites/dados";
import { linkConviteWhatsApp, mensagemConvite, pareceCelular } from "@/lib/convites/ranking";
import { dataCurta } from "@/lib/propostas/formato";
import { acessoEquipe } from "../acesso";
import { AcoesPrestador, BuscaPrestadores } from "./acoes-convite";

export const metadata: Metadata = { title: "Convidar prestadores" };

const ROTULO = {
  encontrado: "Ainda não convidado",
  convidado: "Convidado",
  sem_whatsapp: "Sem WhatsApp",
  pediu_sair: "Pediu para sair",
} as const;

async function origem() {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host");
  return `${h.get("x-forwarded-proto") ?? "https"}://${host}`;
}

function telefoneLegivel(t: string) {
  const n = t.slice(2);
  return n.length === 11 ? `(${n.slice(0, 2)}) ${n.slice(2, 7)}-${n.slice(7)}` : `(${n.slice(0, 2)}) ${n.slice(2, 6)}-${n.slice(6)}`;
}

function Prestador({ p, pedido, link }: { p: PrestadorDaLista; pedido: PedidoParaConvidar; link: string }) {
  const whats =
    p.telefone && p.nome
      ? linkConviteWhatsApp(p.telefone, mensagemConvite({ nome: p.nome, resumo: pedido.resumo, cidade: pedido.cidade, link }))
      : null;
  return (
    <li className="space-y-2 rounded-2xl border border-border p-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold">{p.nome ?? "Dados apagados (mais de 30 dias)"}</p>
          <p className="text-sm text-muted">
            {p.nota != null && (
              <span className="inline-flex items-center gap-0.5">
                <Star className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                {p.nota.toLocaleString("pt-BR")} ({p.avaliacoes ?? 0} {p.avaliacoes === 1 ? "avaliação" : "avaliações"})
              </span>
            )}
            {p.nota == null && "Sem avaliações"}
            {p.distancia_km != null && ` · ${p.distancia_km.toLocaleString("pt-BR")} km do centro`}
          </p>
          {p.telefone && (
            <p className="text-sm text-muted">
              {telefoneLegivel(p.telefone)}
              {!pareceCelular(p.telefone) && " · telefone fixo, pode não ter WhatsApp"}
            </p>
          )}
          {p.maps_url && (
            <a href={p.maps_url} target="_blank" rel="noopener noreferrer" className="text-sm text-primary underline">
              Ver no Google Maps
            </a>
          )}
        </div>
        <span className="shrink-0 rounded-full bg-surface-muted px-2.5 py-0.5 text-xs font-semibold">
          {ROTULO[p.status]}
          {p.convidado_em && p.status === "convidado" && ` em ${dataCurta.format(new Date(p.convidado_em))}`}
        </span>
      </div>
      <AcoesPrestador prestadorId={p.id} linkWhatsApp={whats} status={p.status} />
    </li>
  );
}

async function Lista() {
  const acesso = await acessoEquipe("/equipe/convites");
  if ("aviso" in acesso) return acesso.aviso;

  let pedidos: PedidoParaConvidar[];
  let grupos: Awaited<ReturnType<typeof prestadoresDosPedidos>>;
  try {
    pedidos = await painelConvites(acesso.supabase);
    grupos = await prestadoresDosPedidos(
      acesso.supabase,
      pedidos.map((p) => p.request_id),
    );
  } catch (erro) {
    console.error("[equipe] falha ao listar convites", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar os pedidos agora.
      </p>
    );
  }
  const link = `${await origem()}/fornecedor/cadastro`;

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Assim que um pedido chega, a IA já procura no Google Maps quem atende na cidade e deixa a lista aqui. É só
        convidar pelo seu WhatsApp: a mensagem já vai pronta, com o link de cadastro. Se a lista não servir, mude as
        palavras e busque de novo. O cliente vê só quantos foram encontrados e convidados, nunca o nome ou o telefone. Mande
        poucos convites por dia e marque quem responder SAIR.
      </p>
      {!pedidos.length && (
        <p className="rounded-3xl border border-dashed border-border p-8 text-center text-muted">
          Nenhum pedido aberto nos últimos 30 dias.
        </p>
      )}
      <ul className="space-y-4">
        {pedidos.map((pedido) => {
          const lista = grupos.get(pedido.request_id) ?? [];
          return (
            <li key={pedido.request_id} id={`pedido-${pedido.request_id}`} className="scroll-mt-4 space-y-4 rounded-3xl border border-border bg-surface p-5 shadow-sm">
              <div>
                <p className="text-lg font-bold">{pedido.resumo}</p>
                <p className="text-sm text-muted">
                  {[pedido.categoria, pedido.cidade, `publicado em ${dataCurta.format(new Date(pedido.publicada_em))}`]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
                <p className="mt-1 text-sm">
                  {pedido.fornecedores_avisados} {pedido.fornecedores_avisados === 1 ? "cadastrado avisado" : "cadastrados avisados"} ·{" "}
                  {pedido.propostas} {pedido.propostas === 1 ? "proposta" : "propostas"} · {pedido.convidados} de{" "}
                  {pedido.encontrados} convidados
                </p>
                <Link href={`/solicitacoes/${pedido.request_id}`} className="mt-2 inline-block text-sm font-semibold text-primary hover:underline">
                  Abrir o pedido para falar com o cliente →
                </Link>
              </div>
              <BuscaPrestadores
                pedidoId={pedido.request_id}
                termoInicial={pedido.termo_buscado ?? pedido.termo_sugerido ?? pedido.categoria ?? ""}
                jaBuscou={Boolean(pedido.buscado_em)}
              />
              {!!lista.length && (
                <ul className="space-y-3">
                  {lista.map((p) => (
                    <Prestador key={p.id} p={p} pedido={pedido} link={link} />
                  ))}
                </ul>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function ConvitesEquipePage() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-6 sm:px-6">
        <Link href="/equipe" className="text-sm text-primary hover:underline">
          ← Painel da equipe
        </Link>
        <h1 className="mt-2 text-2xl font-extrabold tracking-tight">Convidar prestadores</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Lista />
          </Suspense>
        </div>
      </main>
    </>
  );
}

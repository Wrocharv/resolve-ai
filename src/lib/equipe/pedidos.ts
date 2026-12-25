import { z } from "zod";

/**
 * Pedidos no painel da equipe: apagar (arquivar, com volta) e marcar como resolvido.
 *
 * Apagar NÃO remove nada do banco: o pedido vai para "cancelada" e guarda em
 * detalhes.arquivo quem apagou, quando e a situação anterior. Restaurar devolve a
 * situação anterior. Propostas, oportunidades, convites e atendimento ficam intactos;
 * como o pedido deixa de estar aberto, ninguém consegue mandar ou aceitar proposta nele.
 */

export type StatusPedido = "rascunho" | "publicada" | "em_negociacao" | "contratada" | "concluida" | "cancelada";

export type MarcaArquivo = { em: string; por: string; status_anterior: StatusPedido; motivo?: string | null };
export type MarcaResolucao = { em: string; por: string; status_anterior: StatusPedido };

export type Situacao = "aberto" | "resolvido" | "apagado" | "cancelado" | "rascunho";

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  aberto: "Aberto",
  resolvido: "Atendido / resolvido",
  apagado: "Apagado",
  cancelado: "Cancelado pelo cliente",
  rascunho: "Rascunho",
};

export const FILTROS_PEDIDO = [
  ["aberto", "Abertos"],
  ["resolvido", "Resolvidos"],
  ["apagado", "Apagados"],
  ["todos", "Todos"],
] as const;

const ABERTOS: StatusPedido[] = ["publicada", "em_negociacao", "contratada"];

type Detalhes = { arquivo?: MarcaArquivo | null; resolucao?: MarcaResolucao | null } & Record<string, unknown>;

export function lerDetalhes(d: unknown): Detalhes {
  return d && typeof d === "object" && !Array.isArray(d) ? (d as Detalhes) : {};
}

export function situacaoDoPedido(status: StatusPedido, detalhes: unknown): Situacao {
  if (status === "cancelada") return lerDetalhes(detalhes).arquivo ? "apagado" : "cancelado";
  if (status === "concluida") return "resolvido";
  if (status === "rascunho") return "rascunho";
  return "aberto";
}

/** Por que este pedido não pode ser apagado, ou null se pode. */
export function motivoParaNaoApagar(p: { status: StatusPedido; detalhes: unknown; propostasAceitas: number; taxas: number }) {
  if (situacaoDoPedido(p.status, p.detalhes) === "apagado") return "Este pedido já está apagado.";
  if (p.status === "cancelada") return "O próprio cliente cancelou este pedido.";
  if (p.propostasAceitas > 0 || p.taxas > 0) {
    return "Este pedido tem proposta aceita ou taxa de contato. Para não perder o registro do negócio, marque como resolvido em vez de apagar.";
  }
  return null;
}

export function motivoParaNaoResolver(status: StatusPedido) {
  return ABERTOS.includes(status) ? null : "Só dá para marcar como resolvido um pedido aberto.";
}

/** Detalhes gravados ao apagar. */
export function detalhesAoApagar(detalhes: unknown, marca: MarcaArquivo): Detalhes {
  return { ...lerDetalhes(detalhes), arquivo: marca };
}

/** Detalhes e situação ao restaurar; null se o pedido não foi apagado pela equipe. */
export function aoRestaurar(
  detalhes: unknown,
  quem: string,
  agora: string,
): { status: StatusPedido; detalhes: Record<string, unknown> } | null {
  const d = lerDetalhes(detalhes);
  if (!d.arquivo) return null;
  const { arquivo, ...resto } = d as Detalhes & { arquivo: MarcaArquivo };
  const outros: Record<string, unknown> = resto;
  const historico = Array.isArray(outros.arquivo_historico) ? outros.arquivo_historico : [];
  return {
    status: arquivo.status_anterior,
    detalhes: { ...outros, arquivo_historico: [...historico, { ...arquivo, restaurado_em: agora, restaurado_por: quem }] },
  };
}

export function detalhesAoResolver(detalhes: unknown, marca: MarcaResolucao): Detalhes {
  return { ...lerDetalhes(detalhes), resolucao: marca };
}

/** Situação ao reabrir: a que o pedido tinha antes de ser resolvido. */
export function aoReabrir(detalhes: unknown) {
  const { resolucao, ...resto } = lerDetalhes(detalhes);
  const anterior = resolucao?.status_anterior;
  const outros: Record<string, unknown> = resto;
  return {
    status: (anterior && ABERTOS.includes(anterior) ? anterior : "publicada") as StatusPedido,
    detalhes: outros,
  };
}

export const pedidoIdSchema = z.object({ pedidoId: z.uuid("Pedido inválido.") });

export const apagarPedidoSchema = z.object({
  pedidoId: z.uuid("Pedido inválido."),
  motivo: z.string().trim().max(300, "Use no máximo 300 caracteres.").optional().default(""),
});

export const situacaoPedidoSchema = z.object({
  pedidoId: z.uuid("Pedido inválido."),
  situacao: z.enum(["resolvido", "aberto"]),
});

export function lerFiltroPedido(valor: unknown): (typeof FILTROS_PEDIDO)[number][0] {
  const v = typeof valor === "string" ? valor : "";
  return (FILTROS_PEDIDO.find(([c]) => c === v) ?? FILTROS_PEDIDO[0])[0];
}

export function passaNoFiltro(situacao: Situacao, filtro: (typeof FILTROS_PEDIDO)[number][0]) {
  // "Todos" junta abertos e resolvidos; os apagados (teste, engano) ficam só na aba "Apagados".
  if (filtro === "todos") return situacao !== "apagado";
  return situacao === filtro;
}

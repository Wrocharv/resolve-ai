import { z } from "zod";

export const ROTULO_TAXA = {
  pendente: "Pendente",
  paga: "Paga",
  dispensada: "Dispensada",
  estornada: "Estornada",
} as const;

export const FILTROS_FORNECEDOR = [
  ["em_analise", "Em análise"],
  ["aprovado", "Aprovados"],
  ["suspenso", "Suspensos"],
  ["recusado", "Recusados"],
  ["todos", "Todos"],
] as const;

export const FILTROS_TAXA = [
  ["pendente", "Pendentes"],
  ["paga", "Pagas"],
  ["dispensada", "Dispensadas"],
  ["estornada", "Estornadas"],
  ["todas", "Todas"],
] as const;

/** Lê o filtro da URL; valor desconhecido volta para o primeiro (o que pede ação). */
export function lerFiltro<T extends readonly (readonly [string, string])[]>(filtros: T, valor: unknown): T[number][0] {
  const v = typeof valor === "string" ? valor : "";
  return (filtros.find(([chave]) => chave === v) ?? filtros[0])[0];
}

export const situacaoFornecedorSchema = z
  .object({
    fornecedorId: z.uuid(),
    status: z.enum(["aprovado", "recusado", "suspenso"]),
    motivo: z.string().trim().max(500, "Use no máximo 500 caracteres.").optional().default(""),
  })
  .refine((d) => d.status === "aprovado" || d.motivo.length >= 5, {
    message: "Explique o motivo em poucas palavras. O fornecedor vai ler.",
    path: ["motivo"],
  });

export const situacaoTaxaSchema = z.object({
  taxaId: z.uuid(),
  status: z.enum(["paga", "dispensada", "estornada"]),
  referencia: z.string().trim().max(200, "Use no máximo 200 caracteres.").optional().default(""),
});

import { z } from "zod";

export const VALIDADES_DIAS = [3, 7, 15, 30] as const;

export const ROTULO_OPORTUNIDADE = {
  nova: "Nova",
  vista: "Vista",
  respondida: "Proposta enviada",
  dispensada: "Dispensada",
  encerrada: "Encerrada",
} as const;

export const ROTULO_PROPOSTA = {
  enviada: "Aguardando o cliente",
  aceita: "Aceita",
  recusada: "Não escolhida",
  retirada: "Retirada",
} as const;

/** "1.234,56", "1234.56", "R$ 450" → número. null quando não dá para entender. */
export function lerValorEmReais(texto: string): number | null {
  const limpo = texto.replace(/[R$\s]/g, "");
  if (!limpo) return null;
  let normal = limpo;
  if (limpo.includes(",")) normal = limpo.replace(/\./g, "").replace(",", ".");
  else if (/^\d{1,3}(\.\d{3})+$/.test(limpo)) normal = limpo.replace(/\./g, "");
  if (!/^\d+(\.\d{1,2})?$/.test(normal)) return null;
  return Number(normal);
}

/** Data (AAAA-MM-DD) daqui a N dias no fuso de Brasília. */
export function dataDaquiA(dias: number, agora = new Date()) {
  const brasilia = new Date(agora.getTime() - 3 * 60 * 60 * 1000);
  brasilia.setUTCDate(brasilia.getUTCDate() + dias);
  return brasilia.toISOString().slice(0, 10);
}

export const propostaSchema = z.object({
  oportunidadeId: z.uuid(),
  valor: z
    .string()
    .transform(lerValorEmReais)
    .refine((v): v is number => v !== null && v > 0 && v < 10_000_000, "Informe o valor em reais, por exemplo 450,00."),
  prazoDias: z.coerce
    .number({ error: "Informe em quantos dias você resolve." })
    .int("Use um número inteiro de dias.")
    .min(0, "O prazo não pode ser negativo.")
    .max(365, "O prazo máximo é de 365 dias."),
  validadeDias: z.coerce
    .number()
    .refine((d) => (VALIDADES_DIAS as readonly number[]).includes(d), "Escolha a validade."),
  descricao: z.string().trim().min(10, "Descreva o que está incluso (pelo menos 10 letras).").max(2000),
  condicoes: z
    .string()
    .trim()
    .max(500)
    .transform((c) => c || null),
});

export function lerFormularioProposta(f: FormData) {
  return {
    oportunidadeId: f.get("oportunidadeId") ?? "",
    valor: f.get("valor") ?? "",
    prazoDias: f.get("prazoDias") ?? "",
    validadeDias: f.get("validadeDias") ?? "",
    descricao: f.get("descricao") ?? "",
    condicoes: f.get("condicoes") ?? "",
  };
}

export type PropostaRecebida = {
  id: string;
  status: keyof typeof ROTULO_PROPOSTA;
  valor: number;
  prazo_dias: number;
  validade: string;
  descricao: string;
  condicoes_pagamento: string | null;
  enviada_em: string;
  fornecedor_nome: string;
  fornecedor_pessoa: "fisica" | "juridica";
  fornecedor_atende_emergencia: boolean;
  fornecedor_desde: string;
  fornecedor_telefone: string | null;
  contato_liberado: boolean;
};

/** Destaques para comparar: menor preço e menor prazo entre as propostas em aberto. */
export function destaques(propostas: Pick<PropostaRecebida, "id" | "status" | "valor" | "prazo_dias">[]) {
  const abertas = propostas.filter((p) => p.status === "enviada");
  const resultado = new Map<string, string[]>();
  if (abertas.length < 2) return resultado;
  const menorValor = Math.min(...abertas.map((p) => Number(p.valor)));
  const menorPrazo = Math.min(...abertas.map((p) => p.prazo_dias));
  for (const p of abertas) {
    const marcas: string[] = [];
    if (Number(p.valor) === menorValor) marcas.push("Menor preço");
    if (p.prazo_dias === menorPrazo) marcas.push("Mais rápido");
    if (marcas.length) resultado.set(p.id, marcas);
  }
  return resultado;
}

export function textoPrazo(dias: number) {
  if (dias === 0) return "No mesmo dia";
  if (dias === 1) return "Em 1 dia";
  return `Em ${dias} dias`;
}

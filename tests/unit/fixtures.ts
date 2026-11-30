import type { Demanda } from "@/lib/ai/schema";

export function demandaExemplo(parcial: Partial<Demanda> = {}): Demanda {
  return {
    resumo: "Conserto de geladeira que parou de gelar",
    tipo: "servico",
    categoria: "Refrigeração",
    subcategoria: "Geladeira",
    urgencia: "hoje",
    quantidade: null,
    orcamento: null,
    prazo: null,
    localizacao: "Rio Verde, GO",
    modalidade: "presencial",
    detalhes_tecnicos: ["Parou de gelar desde ontem"],
    preferencias: [],
    perguntas: [{ texto: "Qual a marca e o modelo da geladeira?", opcoes: [], sobre_local: false }],
    completa: false,
    termo_busca: "conserto de geladeira",
    referencia_preco: { minimo: 150, maximo: 400, observacao: "Depende da peça que precisar trocar." },
    observacao_seguranca: null,
    ...parcial,
  };
}

// 1x1 PNG transparente
export const PNG_1PX =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==";

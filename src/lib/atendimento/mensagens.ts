import { reais } from "@/lib/propostas/formato";

export const ETAPAS = ["aguardando", "negociando", "fechado", "em_entrega", "entregue", "perdido"] as const;
export type EtapaAtendimento = (typeof ETAPAS)[number];

export const ROTULO_ETAPA: Record<EtapaAtendimento, string> = {
  aguardando: "Ninguém falou com o cliente ainda",
  negociando: "Negociando",
  fechado: "Fechado, falta o entregador",
  em_entrega: "Saiu para entrega",
  entregue: "Entregue",
  perdido: "Perdido",
};

/** Etapas em que o pedido já está com o entregador (ou pronto para ir). */
export const NA_ENTREGA: EtapaAtendimento[] = ["fechado", "em_entrega", "entregue"];

/** Só dígitos, sem o 55: DDD + número (10 ou 11 dígitos). */
export function normalizarTelefone(texto: string) {
  let d = texto.replace(/\D/g, "");
  if (d.length >= 12 && d.startsWith("55")) d = d.slice(2);
  if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[0-9]{10,11}$/.test(d) ? d : null;
}

export function linkWhatsAppComTexto(telefone: string, texto: string) {
  return `https://wa.me/55${telefone}?text=${encodeURIComponent(texto)}`;
}

export function primeiroNome(nome: string | null | undefined) {
  return nome?.trim().split(/\s+/)[0] || null;
}

export function mensagemParaCliente(o: { nome: string | null; resumo: string }) {
  const nome = primeiroNome(o.nome);
  return [
    `Olá${nome ? `, ${nome}` : ""}! Aqui é da equipe Resolve Aqui.`,
    `Recebemos seu pedido: "${o.resumo}".`,
    "Podemos resolver isso para você agora. Posso te passar as opções e o valor?",
  ].join("\n");
}

export function mensagemParaEntregador(o: {
  resumo: string;
  endereco: string | null;
  clienteNome: string | null;
  clienteTelefone: string | null;
  valor: number | null;
  taxaEntrega: number | null;
  observacoes: string | null;
  link: string;
}) {
  const total = (o.valor ?? 0) + (o.taxaEntrega ?? 0);
  return [
    "Nova entrega Resolve Aqui",
    `Pedido: ${o.resumo}`,
    o.observacoes ? `Detalhes: ${o.observacoes}` : null,
    `Endereço: ${o.endereco ?? "combinar com o cliente"}`,
    `Cliente: ${[o.clienteNome, o.clienteTelefone].filter(Boolean).join(" · ") || "ver no pedido"}`,
    o.valor != null
      ? `Valor do pedido: ${reais.format(o.valor)}${o.taxaEntrega ? ` + entrega ${reais.format(o.taxaEntrega)} = ${reais.format(total)}` : ""}`
      : null,
    `Pedido no site: ${o.link}`,
  ]
    .filter(Boolean)
    .join("\n");
}

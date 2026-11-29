import { MODALIDADE, TIPO, URGENCIA } from "@/lib/demanda-format";

export const reais = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});
export const dataCurta = new Intl.DateTimeFormat("pt-BR", {
  dateStyle: "short",
  timeZone: "America/Sao_Paulo",
});

export function textoOrcamento(min: number | null, max: number | null) {
  if (min != null && max != null) return `${reais.format(min)} a ${reais.format(max)}`;
  if (max != null) return `Até ${reais.format(max)}`;
  if (min != null) return `A partir de ${reais.format(min)}`;
  return null;
}

export function linhasDoPedido(o: {
  tipo: keyof typeof TIPO;
  categoria: string | null;
  urgencia: keyof typeof URGENCIA | null;
  quantidade: number | null;
  quantidade_unidade: string | null;
  orcamento_min: number | null;
  orcamento_max: number | null;
  prazo: string | null;
  modalidade: keyof typeof MODALIDADE | null;
  cidade: string | null;
}): [string, string][] {
  const linhas: [string, string | null][] = [
    ["Tipo", TIPO[o.tipo]],
    ["Categoria", o.categoria],
    ["Urgência", o.urgencia ? URGENCIA[o.urgencia] : null],
    ["Quantidade", o.quantidade ? `${o.quantidade} ${o.quantidade_unidade ?? ""}`.trim() : null],
    ["Orçamento do cliente", textoOrcamento(o.orcamento_min, o.orcamento_max)],
    ["Prazo desejado", o.prazo],
    ["Atendimento", o.modalidade ? MODALIDADE[o.modalidade] : null],
    ["Cidade", o.cidade],
  ];
  return linhas.filter((l): l is [string, string] => Boolean(l[1]));
}

/** Link do WhatsApp para um telefone brasileiro só com dígitos (DDD + número). */
export function linkWhatsApp(telefone: string) {
  return `https://wa.me/55${telefone}`;
}

export function telefoneFormatado(t: string) {
  return t.length === 11
    ? `(${t.slice(0, 2)}) ${t.slice(2, 7)}-${t.slice(7)}`
    : `(${t.slice(0, 2)}) ${t.slice(2, 6)}-${t.slice(6)}`;
}

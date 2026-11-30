import type { Demanda, Pergunta } from "@/lib/ai/schema";
import { completarLocal } from "@/lib/bairros-rio-verde";

export const TIPO: Record<Demanda["tipo"], string> = {
  produto: "Produto",
  servico: "Serviço",
  produto_e_servico: "Produto e serviço",
  projeto: "Projeto",
};

export const URGENCIA: Record<NonNullable<Demanda["urgencia"]>, string> = {
  imediata: "Imediata",
  hoje: "Hoje",
  esta_semana: "Esta semana",
  este_mes: "Este mês",
  sem_pressa: "Sem pressa",
};

export const MODALIDADE: Record<NonNullable<Demanda["modalidade"]>, string> = {
  presencial: "Presencial",
  remoto: "Remoto",
  entrega: "Entrega",
  indiferente: "Tanto faz",
};

const reais = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

function formatarOrcamento(o: NonNullable<Demanda["orcamento"]>) {
  if (o.minimo != null && o.maximo != null) return `${reais.format(o.minimo)} a ${reais.format(o.maximo)}`;
  if (o.maximo != null) return `Até ${reais.format(o.maximo)}`;
  if (o.minimo != null) return `A partir de ${reais.format(o.minimo)}`;
  return null;
}

/** Linhas "rótulo: valor" só com o que foi informado. Nada é preenchido por suposição. */
export function camposDaDemanda(d: Demanda): { rotulo: string; valor: string }[] {
  const linhas: { rotulo: string; valor: string | null }[] = [
    { rotulo: "Tipo", valor: TIPO[d.tipo] },
    { rotulo: "Categoria", valor: d.subcategoria ? `${d.categoria} · ${d.subcategoria}` : d.categoria },
    { rotulo: "Urgência", valor: d.urgencia ? URGENCIA[d.urgencia] : null },
    { rotulo: "Quantidade", valor: d.quantidade ? `${d.quantidade.valor} ${d.quantidade.unidade}` : null },
    { rotulo: "Orçamento", valor: d.orcamento ? formatarOrcamento(d.orcamento) : null },
    { rotulo: "Prazo", valor: d.prazo },
    { rotulo: "Local", valor: d.localizacao },
    { rotulo: "Atendimento", valor: d.modalidade ? MODALIDADE[d.modalidade] : null },
  ];
  return linhas.filter((l): l is { rotulo: string; valor: string } => Boolean(l.valor));
}

/** Texto que entra no histórico como fala do assistente, para a próxima rodada ter contexto. */
export function textoDoAssistente(d: Demanda): string {
  const partes = [`Entendi: ${d.resumo}`];
  if (d.perguntas.length) partes.push(`Perguntas: ${d.perguntas.map((p) => p.texto).join(" ")}`);
  return partes.join("\n");
}

/** Junta as respostas numa mensagem só, na ordem das perguntas, para a IA. */
export function montarRespostas(perguntas: Pergunta[], respostas: string[]) {
  return perguntas
    .map((p, i) => {
      const r = respostas[i]?.trim();
      if (!r) return null;
      return `${p.texto} Resposta: ${p.sobre_local ? completarLocal(r) : r}`;
    })
    .filter(Boolean)
    .join("\n");
}

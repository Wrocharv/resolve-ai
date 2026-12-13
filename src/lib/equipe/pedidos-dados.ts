import "server-only";
import { criarClienteServico } from "@/lib/supabase/servico";
import { lerDetalhes, situacaoDoPedido, type Situacao, type StatusPedido } from "./pedidos";

export type PedidoDaEquipe = {
  id: string;
  resumo: string;
  descricao: string;
  status: StatusPedido;
  situacao: Situacao;
  categoria: string | null;
  local: string | null;
  criado_em: string;
  cliente_nome: string | null;
  cliente_telefone: string | null;
  propostas: number;
  propostas_aceitas: number;
  taxas: number;
  apagado_em: string | null;
  apagado_motivo: string | null;
  resolvido_em: string | null;
};

type Linha = {
  id: string;
  resumo: string;
  descricao_original: string;
  status: StatusPedido;
  detalhes: unknown;
  categoria_sugerida: string | null;
  bairro: string | null;
  created_at: string;
  criado_por: string;
  categoria: { nome: string } | { nome: string }[] | null;
};

/**
 * Todos os pedidos (inclusive apagados) para o painel. Usa a chave de serviço:
 * só chamar DEPOIS de conferir que quem pediu é da equipe.
 */
export async function pedidosDaEquipe(limite = 300): Promise<PedidoDaEquipe[]> {
  const db = criarClienteServico();
  if (!db) throw new Error("chave de serviço ausente");

  const { data, error } = await db
    .from("requests")
    .select("id, resumo, descricao_original, status, detalhes, categoria_sugerida, bairro, created_at, criado_por, categoria:categories(nome)")
    .neq("status", "rascunho")
    .order("created_at", { ascending: false })
    .limit(limite);
  if (error) throw new Error(error.message);
  const linhas = (data ?? []) as unknown as Linha[];
  if (!linhas.length) return [];

  const ids = linhas.map((l) => l.id);
  const donos = [...new Set(linhas.map((l) => l.criado_por))];
  const [perfis, propostas, taxas] = await Promise.all([
    db.from("profiles").select("id, nome, telefone").in("id", donos),
    db.from("proposals").select("request_id, status").in("request_id", ids),
    db.from("contact_fees").select("request_id").in("request_id", ids),
  ]);
  for (const r of [perfis, propostas, taxas]) if (r.error) throw new Error(r.error.message);

  const perfil = new Map((perfis.data ?? []).map((p) => [p.id as string, p as { nome: string | null; telefone: string | null }]));
  const conta = (lista: { request_id: string }[], id: string) => lista.filter((x) => x.request_id === id).length;
  const props = (propostas.data ?? []) as { request_id: string; status: string }[];
  const fees = (taxas.data ?? []) as { request_id: string }[];

  return linhas.map((l) => {
    const d = lerDetalhes(l.detalhes);
    const cat = Array.isArray(l.categoria) ? l.categoria[0] : l.categoria;
    const local = typeof d.localizacao_informada === "string" ? d.localizacao_informada : l.bairro;
    return {
      id: l.id,
      resumo: l.resumo,
      descricao: l.descricao_original,
      status: l.status,
      situacao: situacaoDoPedido(l.status, l.detalhes),
      categoria: cat?.nome ?? l.categoria_sugerida,
      local: local ?? null,
      criado_em: l.created_at,
      cliente_nome: perfil.get(l.criado_por)?.nome ?? null,
      cliente_telefone: perfil.get(l.criado_por)?.telefone ?? null,
      propostas: conta(props, l.id),
      propostas_aceitas: props.filter((p) => p.request_id === l.id && p.status === "aceita").length,
      taxas: conta(fees, l.id),
      apagado_em: d.arquivo?.em ?? null,
      apagado_motivo: d.arquivo?.motivo ?? null,
      resolvido_em: l.status === "concluida" ? (d.resolucao?.em ?? null) : null,
    };
  });
}

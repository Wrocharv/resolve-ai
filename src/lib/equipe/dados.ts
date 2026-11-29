import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

export type PapelEquipe = "admin" | "moderador";
export type SituacaoFornecedor = "em_analise" | "aprovado" | "recusado" | "suspenso";
export type SituacaoTaxa = "pendente" | "paga" | "dispensada" | "estornada";

export type CadastroParaAnalise = {
  id: string;
  status: SituacaoFornecedor;
  pessoa: "fisica" | "juridica";
  nome_publico: string;
  documento: string;
  telefone: string;
  email_contato: string | null;
  email_conta: string | null;
  descricao: string | null;
  atende_emergencia: boolean;
  motivo_status: string | null;
  categorias: string[];
  areas: string[];
  criado_em: string;
  analisado_em: string | null;
};

export type TaxaDoPainel = {
  id: string;
  status: SituacaoTaxa;
  valor: number;
  criada_em: string;
  pago_em: string | null;
  referencia_pagamento: string | null;
  fornecedor_nome: string;
  fornecedor_telefone: string;
  fornecedor_email: string | null;
  pedido_resumo: string;
  categoria: string | null;
  proposta_valor: number;
};

/** Papel do usuário na equipe da plataforma, ou null se não for da equipe. A RLS só mostra a própria linha. */
export async function papelNaEquipe(supabase: Cliente, usuarioId: string): Promise<PapelEquipe | null> {
  const { data, error } = await supabase.from("platform_admins").select("papel").eq("user_id", usuarioId).maybeSingle();
  if (error) throw new Error(error.message);
  return (data?.papel as PapelEquipe | undefined) ?? null;
}

export async function painelFornecedores(supabase: Cliente, status: SituacaoFornecedor | null) {
  const { data, error } = await supabase.rpc("painel_fornecedores", status ? { p_status: status } : {});
  if (error) throw new Error(error.message);
  return (data ?? []) as CadastroParaAnalise[];
}

export async function painelTaxas(supabase: Cliente, status: SituacaoTaxa | null) {
  const { data, error } = await supabase.rpc("painel_taxas", status ? { p_status: status } : {});
  if (error) throw new Error(error.message);
  return ((data ?? []) as TaxaDoPainel[]).map((t) => ({
    ...t,
    valor: Number(t.valor),
    proposta_valor: Number(t.proposta_valor),
  }));
}

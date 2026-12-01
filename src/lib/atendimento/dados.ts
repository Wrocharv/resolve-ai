import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";
import type { EtapaAtendimento } from "./mensagens";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

export type FichaAtendimento = {
  etapa: EtapaAtendimento;
  valor_fechado: number | null;
  observacoes: string | null;
  endereco_entrega: string | null;
  entregador_nome: string | null;
  entregador_telefone: string | null;
  taxa_entrega: number | null;
  fechado_em: string | null;
  saiu_em: string | null;
  entregue_em: string | null;
  atualizado_em: string | null;
  cliente_nome: string | null;
  cliente_email: string | null;
  cliente_telefone: string | null;
};

export type EtapaParaCliente = {
  etapa: EtapaAtendimento;
  valor_fechado: number | null;
  entregador: string | null;
  saiu_em: string | null;
  entregue_em: string | null;
};

const numero = (v: unknown) => (v == null ? null : Number(v));

/** Ficha completa, só para a equipe (a função no banco recusa quem não é). */
export async function fichaAtendimento(supabase: Cliente, pedido: string): Promise<FichaAtendimento | null> {
  const { data, error } = await supabase.rpc("atendimento_do_pedido", { p_request: pedido });
  if (error) throw new Error(error.message);
  const f = (data as FichaAtendimento[] | null)?.[0];
  if (!f) return null;
  return { ...f, valor_fechado: numero(f.valor_fechado), taxa_entrega: numero(f.taxa_entrega) };
}

/** O que o cliente vê: etapa e primeiro nome do entregador. */
export async function etapaParaCliente(supabase: Cliente, pedido: string): Promise<EtapaParaCliente | null> {
  const { data, error } = await supabase.rpc("etapa_do_atendimento", { p_request: pedido });
  if (error) throw new Error(error.message);
  const e = (data as EtapaParaCliente[] | null)?.[0];
  return e ? { ...e, valor_fechado: numero(e.valor_fechado) } : null;
}

import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

export type SituacaoConvite = "encontrado" | "convidado" | "sem_whatsapp" | "pediu_sair";

export type PedidoParaConvidar = {
  request_id: string;
  resumo: string;
  categoria: string | null;
  cidade: string | null;
  cidade_lat: number | null;
  cidade_lng: number | null;
  urgencia: string | null;
  publicada_em: string;
  termo_sugerido: string | null;
  termo_buscado: string | null;
  buscado_em: string | null;
  encontrados: number;
  convidados: number;
  fornecedores_avisados: number;
  propostas: number;
};

export type PrestadorDaLista = {
  id: string;
  request_id: string;
  nome: string | null;
  telefone: string | null;
  endereco: string | null;
  nota: number | null;
  avaliacoes: number | null;
  distancia_km: number | null;
  maps_url: string | null;
  status: SituacaoConvite;
  convidado_em: string | null;
};

export async function painelConvites(supabase: Cliente) {
  const { data, error } = await supabase.rpc("painel_convites");
  if (error) throw new Error(error.message);
  return (data ?? []) as PedidoParaConvidar[];
}

/** Prestadores encontrados para os pedidos, agrupados por pedido. A RLS só deixa a equipe ler. */
export async function prestadoresDosPedidos(supabase: Cliente, pedidos: string[]) {
  const grupos = new Map<string, PrestadorDaLista[]>();
  if (!pedidos.length) return grupos;
  const { data, error } = await supabase
    .from("prospects")
    .select("id, request_id, nome, telefone, endereco, nota, avaliacoes, distancia_km, maps_url, status, convidado_em")
    .in("request_id", pedidos)
    .order("ordem");
  if (error) throw new Error(error.message);
  for (const p of (data ?? []) as PrestadorDaLista[]) {
    const lista = grupos.get(p.request_id) ?? [];
    lista.push({ ...p, nota: p.nota == null ? null : Number(p.nota), distancia_km: p.distancia_km == null ? null : Number(p.distancia_km) });
    grupos.set(p.request_id, lista);
  }
  return grupos;
}

export type ResumoConvites = { buscado: boolean; encontrados: number; convidados: number };

/** O que o cliente vê: só os números. */
export async function resumoConvites(supabase: Cliente, pedido: string): Promise<ResumoConvites | null> {
  const { data, error } = await supabase.rpc("resumo_convites", { p_request: pedido });
  if (error) throw new Error(error.message);
  const linha = (data as ResumoConvites[] | null)?.[0];
  return linha ?? null;
}

export type CadastradoDoPedido = {
  oportunidade_id: string;
  situacao: "nova" | "vista" | "respondida" | "dispensada" | "encerrada";
  nome: string;
  telefone: string;
  atende_emergencia: boolean;
};

/** Fornecedores cadastrados e aprovados que já receberam o pedido. A RLS só deixa a equipe ler os de todos. */
export async function cadastradosDoPedido(supabase: Cliente, pedido: string): Promise<CadastradoDoPedido[]> {
  const { data, error } = await supabase
    .from("opportunities")
    .select("id, status, created_at, suppliers(nome_publico, telefone, atende_emergencia)")
    .eq("request_id", pedido)
    .order("created_at");
  if (error) throw new Error(error.message);
  type Linha = {
    id: string;
    status: CadastradoDoPedido["situacao"];
    suppliers: { nome_publico: string; telefone: string; atende_emergencia: boolean } | null;
  };
  return ((data ?? []) as unknown as Linha[])
    .filter((o) => o.suppliers)
    .map((o) => ({
      oportunidade_id: o.id,
      situacao: o.status,
      nome: o.suppliers!.nome_publico,
      telefone: o.suppliers!.telefone,
      atende_emergencia: o.suppliers!.atende_emergencia,
    }));
}

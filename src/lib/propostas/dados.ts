import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";
import type { PropostaRecebida, ROTULO_OPORTUNIDADE, ROTULO_PROPOSTA } from "./schema";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

export type Oportunidade = {
  id: string;
  status: keyof typeof ROTULO_OPORTUNIDADE;
  criada_em: string;
  resumo: string;
  tipo: "produto" | "servico" | "produto_e_servico" | "projeto";
  categoria: string | null;
  urgencia: "imediata" | "hoje" | "esta_semana" | "este_mes" | "sem_pressa" | null;
  quantidade: number | null;
  quantidade_unidade: string | null;
  orcamento_min: number | null;
  orcamento_max: number | null;
  prazo: string | null;
  modalidade: "presencial" | "remoto" | "entrega" | "indiferente" | null;
  cidade: string | null;
  detalhes_tecnicos: string[];
  pedido_aberto: boolean;
  proposta_id: string | null;
  proposta_status: keyof typeof ROTULO_PROPOSTA | null;
  proposta_valor: number | null;
  proposta_prazo_dias: number | null;
  proposta_validade: string | null;
  proposta_descricao: string | null;
  proposta_condicoes: string | null;
  taxa_valor: number | null;
  taxa_status: "pendente" | "paga" | "dispensada" | "estornada" | null;
};

export async function minhasOportunidades(supabase: Cliente): Promise<Oportunidade[]> {
  const { data, error } = await supabase.rpc("minhas_oportunidades");
  if (error) throw new Error(error.message);
  return (data ?? []) as Oportunidade[];
}

export async function propostasDaSolicitacao(supabase: Cliente, solicitacaoId: string) {
  const [propostas, avisados] = await Promise.all([
    supabase.rpc("propostas_da_solicitacao", { p_request: solicitacaoId }),
    supabase.rpc("fornecedores_avisados", { p_request: solicitacaoId }),
  ]);
  if (propostas.error) throw new Error(propostas.error.message);
  if (avisados.error) throw new Error(avisados.error.message);
  return {
    propostas: (propostas.data ?? []) as PropostaRecebida[],
    avisados: (avisados.data ?? 0) as number,
  };
}

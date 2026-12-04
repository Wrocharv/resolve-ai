import "server-only";
import { criarClienteServico } from "@/lib/supabase/servico";
import type { PedidoParaConvidar } from "./dados";
import { ufDe } from "@/lib/ibge/servidor";
import { cidadeDaBusca } from "@/lib/solicitacoes/local";
import { BuscaNaoConfiguradaError, buscarNoGoogle } from "./google";

/**
 * Assim que o pedido é publicado, o servidor já procura prestadores no Google Maps
 * e deixa a lista pronta no painel da equipe. Sem chave do Google, não faz nada.
 * Nunca derruba a publicação: qualquer falha só fica no log.
 */
export async function buscarPrestadoresAoPublicar(pedidoId: string, deps = { criarClienteServico, buscarNoGoogle }) {
  if (!process.env.GOOGLE_PLACES_API_KEY) return { feito: false, motivo: "sem_chave" } as const;
  const supabase = deps.criarClienteServico();
  if (!supabase) return { feito: false, motivo: "sem_servico" } as const;
  try {
    const { data, error } = await supabase.rpc("painel_convites");
    if (error) throw new Error(error.message);
    const pedido = ((data ?? []) as PedidoParaConvidar[]).find((p) => p.request_id === pedidoId);
    const termo = pedido?.termo_sugerido ?? pedido?.categoria;
    if (!pedido || !termo) return { feito: false, motivo: "sem_termo" } as const;

    // Pedido sem cidade ligada busca na cidade que o cliente escreveu, nunca numa cidade padrão.
    let local: string | null = null;
    if (!pedido.cidade) {
      const { data: linha, error: erroLocal } = await supabase
        .from("requests")
        .select("detalhes")
        .eq("id", pedidoId)
        .maybeSingle();
      if (erroLocal) throw new Error(erroLocal.message);
      local = (linha?.detalhes as { localizacao_informada?: string | null } | null)?.localizacao_informada ?? null;
    }
    const onde = cidadeDaBusca(pedido, local, ufDe);
    // Sem cidade não busca: nunca cai numa cidade padrão.
    if (!onde) return { feito: false, motivo: "sem_cidade" } as const;
    const encontrados = await deps.buscarNoGoogle({ termo, ...onde });
    const gravado = await supabase.rpc("registrar_busca_prestadores", {
      p_request: pedidoId,
      p_termo: termo,
      p_itens: encontrados,
    });
    if (gravado.error) throw new Error(gravado.error.message);
    return { feito: true, encontrados: encontrados.length } as const;
  } catch (erro) {
    if (erro instanceof BuscaNaoConfiguradaError) return { feito: false, motivo: "sem_chave" } as const;
    console.error("[convites] busca automática falhou", pedidoId, erro);
    return { feito: false, motivo: "erro" } as const;
  }
}

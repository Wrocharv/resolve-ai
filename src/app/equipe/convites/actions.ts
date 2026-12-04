"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { painelConvites } from "@/lib/convites/dados";
import { BuscaFalhouError, BuscaNaoConfiguradaError, buscarNoGoogle } from "@/lib/convites/google";
import { ufDe } from "@/lib/ibge/servidor";
import { cidadeDaBusca } from "@/lib/solicitacoes/local";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoConvite = { ok: true; mensagem?: string } | { ok: false; mensagem: string };

async function clienteLogado() {
  const supabase = await criarClienteServidor();
  if (!supabase) return { erro: "O painel ainda não está configurado neste ambiente." } as const;
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) return { erro: "Sua sessão expirou. Entre de novo para continuar." } as const;
  return { supabase } as const;
}

/** Local que o cliente escreveu no pedido. Só é chamado depois do painel confirmar que é da equipe. */
async function localInformado(
  supabase: NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>,
  pedidoId: string,
): Promise<string | null> {
  const cliente = criarClienteServico() ?? supabase;
  const { data } = await cliente.from("requests").select("detalhes").eq("id", pedidoId).maybeSingle();
  return (data?.detalhes as { localizacao_informada?: string | null } | null)?.localizacao_informada ?? null;
}

const buscaSchema = z.object({
  pedidoId: z.uuid(),
  termo: z.string().trim().min(2, "Escreva o que procurar.").max(100, "Termo muito longo."),
});

export async function buscarPrestadores(entrada: { pedidoId: string; termo: string }): Promise<ResultadoConvite> {
  const dados = buscaSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? "Erro." };

  // O painel confere se é da equipe antes de gastar uma busca no Google.
  let pedido;
  try {
    pedido = (await painelConvites(c.supabase)).find((p) => p.request_id === dados.data.pedidoId);
  } catch {
    return { ok: false, mensagem: "Só a equipe pode buscar prestadores." };
  }
  if (!pedido) return { ok: false, mensagem: "Este pedido não está mais aberto." };

  let encontrados;
  let ondeBuscou = "";
  try {
    const local = pedido.cidade ? null : await localInformado(c.supabase, dados.data.pedidoId);
    const onde = cidadeDaBusca(pedido, local, ufDe);
    if (!onde) return { ok: false, mensagem: "Este pedido não tem cidade. Confira o local com o cliente antes de buscar." };
    ondeBuscou = onde.cidade.split(",")[0];
    encontrados = await buscarNoGoogle({ termo: dados.data.termo, ...onde });
  } catch (erro) {
    if (erro instanceof BuscaNaoConfiguradaError) {
      return { ok: false, mensagem: "A busca no Google Maps ainda não foi ligada. Falta salvar a chave do Google." };
    }
    if (erro instanceof BuscaFalhouError) return { ok: false, mensagem: erro.message };
    console.error("[convites] busca", erro);
    return { ok: false, mensagem: "Não foi possível buscar agora. Tente de novo." };
  }

  const { data: total, error } = await c.supabase.rpc("registrar_busca_prestadores", {
    p_request: dados.data.pedidoId,
    p_termo: dados.data.termo,
    p_itens: encontrados,
  });
  if (error) {
    console.error("[convites] gravar busca", error.code, error.message);
    return { ok: false, mensagem: "Não foi possível salvar a busca. Tente de novo." };
  }
  revalidatePath("/equipe/convites");
  return {
    ok: true,
    mensagem: encontrados.length
      ? `${encontrados.length} com telefone encontrados (${total} na lista deste pedido).`
      : `O Google não trouxe ninguém com telefone em ${ondeBuscou}. Tente outras palavras.`,
  };
}

const marcarSchema = z.object({
  prestadorId: z.uuid(),
  status: z.enum(["convidado", "sem_whatsapp", "pediu_sair", "encontrado"]),
});

export async function marcarConvite(entrada: { prestadorId: string; status: string }): Promise<ResultadoConvite> {
  const dados = marcarSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: "Dados inválidos." };
  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? "Erro." };
  const { error } = await c.supabase.rpc("marcar_convite", { p_prospect: dados.data.prestadorId, p_status: dados.data.status });
  if (error) {
    console.error("[convites] marcar", error.code, error.message);
    if (error.code === "42501") return { ok: false, mensagem: "Só a equipe pode marcar convites." };
    return { ok: false, mensagem: "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath("/equipe/convites");
  return { ok: true };
}

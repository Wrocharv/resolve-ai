"use server";

import { revalidatePath } from "next/cache";
import { situacaoFornecedorSchema, situacaoTaxaSchema } from "@/lib/equipe/schema";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoEquipe = { ok: true } | { ok: false; mensagem: string };

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

async function clienteLogado(): Promise<{ supabase: Cliente } | { erro: string }> {
  const supabase = await criarClienteServidor();
  if (!supabase) return { erro: "O painel ainda não está configurado neste ambiente." };
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) return { erro: "Sua sessão expirou. Entre de novo para continuar." };
  return { supabase };
}

export async function definirSituacaoFornecedor(entrada: {
  fornecedorId: string;
  status: string;
  motivo?: string;
}): Promise<ResultadoEquipe> {
  const dados = situacaoFornecedorSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro };

  const { error } = await c.supabase.rpc("definir_situacao_fornecedor", {
    p_fornecedor: dados.data.fornecedorId,
    p_status: dados.data.status,
    ...(dados.data.motivo ? { p_motivo: dados.data.motivo } : {}),
  });
  if (error) {
    console.error("[equipe] situação do fornecedor", error.code, error.message);
    if (error.code === "42501") return { ok: false, mensagem: "Só a equipe pode analisar cadastros." };
    if (error.code === "P0002") return { ok: false, mensagem: "Este cadastro não existe mais." };
    return { ok: false, mensagem: "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath("/equipe", "layout");
  return { ok: true };
}

export async function atualizarTaxa(entrada: {
  taxaId: string;
  status: string;
  referencia?: string;
}): Promise<ResultadoEquipe> {
  const dados = situacaoTaxaSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro };

  const { error } = await c.supabase.rpc("atualizar_taxa_contato", {
    p_taxa: dados.data.taxaId,
    p_status: dados.data.status,
    ...(dados.data.referencia ? { p_referencia: dados.data.referencia } : {}),
  });
  if (error) {
    console.error("[equipe] taxa", error.code, error.message);
    if (error.code === "42501") return { ok: false, mensagem: "Só administradores alteram taxas." };
    if (error.code === "P0002") return { ok: false, mensagem: "Esta taxa não existe mais." };
    return { ok: false, mensagem: "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath("/equipe", "layout");
  return { ok: true };
}

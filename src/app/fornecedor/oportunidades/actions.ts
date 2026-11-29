"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { dataDaquiA, lerFormularioProposta, propostaSchema } from "@/lib/propostas/schema";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoProposta = {
  ok: boolean;
  mensagem: string | null;
  erros?: Partial<Record<string, string>>;
  valores?: Record<string, string>;
};

const ERRO_PADRAO = "Não foi possível enviar a proposta agora. Tente de novo.";

function mensagemDoBanco(codigo?: string) {
  if (codigo === "22023") return "Este pedido não recebe mais propostas.";
  if (codigo === "42501") return "Você não pode enviar proposta para este pedido.";
  return ERRO_PADRAO;
}

export async function enviarProposta(_anterior: EstadoProposta, formulario: FormData): Promise<EstadoProposta> {
  const bruto = lerFormularioProposta(formulario);
  const valores = Object.fromEntries(Object.entries(bruto).map(([k, v]) => [k, String(v).slice(0, 2000)]));
  const dados = propostaSchema.safeParse(bruto);
  if (!dados.success) {
    const campos = z.flattenError(dados.error).fieldErrors as Record<string, string[] | undefined>;
    return {
      ok: false,
      mensagem: "Revise os campos destacados.",
      erros: Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v?.[0]])),
      valores,
    };
  }

  const supabase = await criarClienteServidor();
  if (!supabase) return { ok: false, mensagem: "As propostas ainda não estão configuradas neste ambiente.", valores };
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub)
    return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para continuar.", valores };

  const d = dados.data;
  const campos = {
    valor: d.valor,
    prazo_dias: d.prazoDias,
    validade: dataDaquiA(d.validadeDias),
    descricao: d.descricao,
    condicoes_pagamento: d.condicoes,
  };

  // Se já existe proposta para esta oportunidade, ela é ajustada (só enquanto está "enviada").
  const { data: existente } = await supabase
    .from("proposals")
    .select("id")
    .eq("opportunity_id", d.oportunidadeId)
    .maybeSingle();

  const { error } = existente
    ? await supabase.from("proposals").update(campos).eq("id", existente.id)
    : await supabase
        .from("proposals")
        // request_id e supplier_id são preenchidos pelo banco a partir da oportunidade.
        .insert({ ...campos, opportunity_id: d.oportunidadeId });

  if (error) {
    console.error("[proposta] falha ao gravar", error.code, error.message);
    return { ok: false, mensagem: mensagemDoBanco(error.code), valores };
  }

  revalidatePath("/fornecedor/oportunidades");
  return {
    ok: true,
    mensagem: existente
      ? "Proposta atualizada."
      : "Proposta enviada. Ela já aparece para o cliente na página do pedido.",
  };
}

export async function retirarProposta(formulario: FormData) {
  const id = z.uuid().safeParse(formulario.get("propostaId"));
  const oportunidade = z.uuid().safeParse(formulario.get("oportunidadeId"));
  if (!id.success || !oportunidade.success) return;
  const supabase = await criarClienteServidor();
  if (!supabase) return;
  const { error } = await supabase.from("proposals").update({ status: "retirada" }).eq("id", id.data);
  if (error) console.error("[proposta] falha ao retirar", error.code, error.message);
  revalidatePath(`/fornecedor/oportunidades/${oportunidade.data}`);
}

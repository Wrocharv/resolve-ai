"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { ETAPAS, normalizarTelefone } from "@/lib/atendimento/mensagens";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoAtendimento = { ok: true } | { ok: false; mensagem: string };

async function clienteLogado() {
  const supabase = await criarClienteServidor();
  if (!supabase) return { erro: "O site ainda não está configurado neste ambiente." } as const;
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo para continuar." } as const;
  return { supabase, usuarioId } as const;
}

const textoOpcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max, `Use no máximo ${max} caracteres.`)
    .transform((t) => t || null)
    .nullable()
    .optional();

const valorOpcional = z
  .union([z.number(), z.string()])
  .nullable()
  .optional()
  .transform((v, ctx) => {
    if (v == null || v === "") return null;
    const n = typeof v === "number" ? v : Number(v.replace(/\./g, "").replace(",", "."));
    if (!Number.isFinite(n) || n < 0 || n > 9_999_999) {
      ctx.addIssue({ code: "custom", message: "Valor inválido." });
      return z.NEVER;
    }
    return Math.round(n * 100) / 100;
  });

const atendimentoSchema = z.object({
  pedidoId: z.uuid(),
  etapa: z.enum(ETAPAS),
  valorFechado: valorOpcional,
  observacoes: textoOpcional(2000),
  enderecoEntrega: textoOpcional(300),
  entregadorNome: textoOpcional(120),
  entregadorTelefone: z.string().nullable().optional(),
  taxaEntrega: valorOpcional,
});

export type EntradaAtendimento = z.input<typeof atendimentoSchema>;

export async function salvarAtendimento(entrada: EntradaAtendimento): Promise<ResultadoAtendimento> {
  const dados = atendimentoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const d = dados.data;

  let telefone: string | null = null;
  if (d.entregadorTelefone?.trim()) {
    telefone = normalizarTelefone(d.entregadorTelefone);
    if (!telefone) return { ok: false, mensagem: "Telefone do entregador inválido. Use DDD + número." };
  }
  if (d.etapa === "em_entrega" && (!d.entregadorNome || !telefone)) {
    return { ok: false, mensagem: "Preencha o nome e o WhatsApp do entregador antes de marcar a saída." };
  }

  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? "Erro." };

  const { error } = await c.supabase.rpc("salvar_atendimento", {
    p_request: d.pedidoId,
    p_etapa: d.etapa,
    p_valor_fechado: d.valorFechado,
    p_observacoes: d.observacoes ?? null,
    p_endereco_entrega: d.enderecoEntrega ?? null,
    p_entregador_nome: d.entregadorNome ?? null,
    p_entregador_telefone: telefone,
    p_taxa_entrega: d.taxaEntrega,
  });
  if (error) {
    if (error.code === "42501") return { ok: false, mensagem: "Só a equipe pode registrar o atendimento." };
    if (error.message.includes("valor fechado")) return { ok: false, mensagem: "Informe o valor fechado com o cliente." };
    if (error.message.includes("não está ativo")) return { ok: false, mensagem: "Este pedido foi cancelado." };
    console.error("[atendimento] salvar", error.message);
    return { ok: false, mensagem: "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath(`/solicitacoes/${d.pedidoId}`);
  return { ok: true };
}

const contatoSchema = z.object({
  pedidoId: z.uuid(),
  nome: z.string().trim().min(2, "Escreva seu nome.").max(120, "Nome muito longo."),
  telefone: z.string(),
});

/** O cliente deixa nome e WhatsApp para a equipe falar com ele. */
export async function salvarMeuContato(entrada: z.input<typeof contatoSchema>): Promise<ResultadoAtendimento> {
  const dados = contatoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const telefone = normalizarTelefone(dados.data.telefone);
  if (!telefone) return { ok: false, mensagem: "WhatsApp inválido. Escreva com DDD, por exemplo (64) 99999-0000." };

  const c = await clienteLogado();
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? "Erro." };

  const { error } = await c.supabase
    .from("profiles")
    .update({ nome: dados.data.nome, telefone })
    .eq("id", c.usuarioId);
  if (error) {
    console.error("[atendimento] contato", error.message);
    return { ok: false, mensagem: "Não foi possível salvar agora. Tente de novo." };
  }
  revalidatePath(`/solicitacoes/${dados.data.pedidoId}`);
  return { ok: true };
}

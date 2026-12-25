"use server";

import { revalidatePath } from "next/cache";
import { papelNaEquipe, type PapelEquipe } from "@/lib/equipe/dados";
import {
  aoReabrir,
  aoRestaurar,
  apagarPedidoSchema,
  detalhesAoApagar,
  detalhesAoResolver,
  motivoParaNaoApagar,
  motivoParaNaoResolver,
  pedidoIdSchema,
  situacaoPedidoSchema,
  type StatusPedido,
} from "@/lib/equipe/pedidos";
import { criarClienteServico } from "@/lib/supabase/servico";
import { criarClienteServidor } from "@/lib/supabase/server";

export type ResultadoPedido = { ok: true } | { ok: false; mensagem: string };

const FALHA = "Não foi possível salvar agora. Tente de novo.";

/** Confere quem está logado e o papel na equipe; só então libera a chave de serviço. */
async function equipe(papeis: PapelEquipe[]) {
  const supabase = await criarClienteServidor();
  if (!supabase) return { erro: "O painel ainda não está configurado neste ambiente." } as const;
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) return { erro: "Sua sessão expirou. Entre de novo para continuar." } as const;
  let papel: PapelEquipe | null;
  try {
    papel = await papelNaEquipe(supabase, usuarioId);
  } catch {
    return { erro: "Não foi possível conferir seu acesso agora." } as const;
  }
  if (!papel || !papeis.includes(papel)) {
    return { erro: papeis.length === 1 ? "Só administradores podem apagar pedidos." : "Só a equipe pode mudar a situação do pedido." } as const;
  }
  const db = criarClienteServico();
  if (!db) return { erro: "O painel ainda não está configurado neste ambiente." } as const;
  return { db, usuarioId } as const;
}

type Banco = NonNullable<ReturnType<typeof criarClienteServico>>;

async function lerPedido(db: Banco, id: string) {
  const { data, error } = await db.from("requests").select("id, status, detalhes").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  return data as { id: string; status: StatusPedido; detalhes: unknown } | null;
}

/** Grava a mudança só se a situação ainda for a lida (evita atropelar outra pessoa da equipe). */
async function gravar(db: Banco, id: string, statusLido: StatusPedido, novo: { status: StatusPedido; detalhes: unknown }) {
  const { data, error } = await db
    .from("requests")
    .update({ status: novo.status, detalhes: novo.detalhes })
    .eq("id", id)
    .eq("status", statusLido)
    .select("id");
  if (error) throw new Error(error.message);
  return (data ?? []).length === 1;
}

async function auditar(db: Banco, quem: string, acao: string, id: string, dados: Record<string, unknown>) {
  const { error } = await db
    .from("audit_logs")
    .insert({ actor_id: quem, acao, entidade: "requests", entidade_id: id, dados });
  if (error) console.error("[AUDITORIA FALHOU]", acao, id, error.message);
}

function atualizarTelas(id: string) {
  revalidatePath("/equipe", "layout");
  revalidatePath(`/solicitacoes/${id}`);
}

export async function apagarPedido(entrada: { pedidoId: string; motivo?: string }): Promise<ResultadoPedido> {
  const dados = apagarPedidoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: dados.error.issues[0]?.message ?? "Dados inválidos." };
  const c = await equipe(["admin"]);
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? FALHA };
  const { pedidoId, motivo } = dados.data;

  try {
    const pedido = await lerPedido(c.db, pedidoId);
    if (!pedido) return { ok: false, mensagem: "Este pedido não existe mais." };
    const [aceitas, taxas] = await Promise.all([
      c.db.from("proposals").select("id", { count: "exact", head: true }).eq("request_id", pedidoId).eq("status", "aceita"),
      c.db.from("contact_fees").select("id", { count: "exact", head: true }).eq("request_id", pedidoId),
    ]);
    if (aceitas.error || taxas.error) throw new Error((aceitas.error ?? taxas.error)!.message);
    const bloqueio = motivoParaNaoApagar({
      status: pedido.status,
      detalhes: pedido.detalhes,
      propostasAceitas: aceitas.count ?? 0,
      taxas: taxas.count ?? 0,
    });
    if (bloqueio) return { ok: false, mensagem: bloqueio };

    const marca = { em: new Date().toISOString(), por: c.usuarioId, status_anterior: pedido.status, motivo: motivo || null };
    const ok = await gravar(c.db, pedidoId, pedido.status, { status: "cancelada", detalhes: detalhesAoApagar(pedido.detalhes, marca) });
    if (!ok) return { ok: false, mensagem: "O pedido mudou enquanto você olhava. Atualize a página e tente de novo." };
    await auditar(c.db, c.usuarioId, "apagar_pedido", pedidoId, { status_anterior: pedido.status, motivo: motivo || null });
  } catch (erro) {
    console.error("[equipe] apagar pedido", erro);
    return { ok: false, mensagem: FALHA };
  }
  atualizarTelas(pedidoId);
  return { ok: true };
}

export async function restaurarPedido(entrada: { pedidoId: string }): Promise<ResultadoPedido> {
  const dados = pedidoIdSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: "Pedido inválido." };
  const c = await equipe(["admin"]);
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? FALHA };
  const { pedidoId } = dados.data;

  try {
    const pedido = await lerPedido(c.db, pedidoId);
    if (!pedido) return { ok: false, mensagem: "Este pedido não existe mais." };
    const novo = pedido.status === "cancelada" ? aoRestaurar(pedido.detalhes, c.usuarioId, new Date().toISOString()) : null;
    if (!novo) return { ok: false, mensagem: "Este pedido não está apagado." };
    if (!(await gravar(c.db, pedidoId, pedido.status, novo))) {
      return { ok: false, mensagem: "O pedido mudou enquanto você olhava. Atualize a página e tente de novo." };
    }
    await auditar(c.db, c.usuarioId, "restaurar_pedido", pedidoId, { status_restaurado: novo.status });
  } catch (erro) {
    console.error("[equipe] restaurar pedido", erro);
    return { ok: false, mensagem: FALHA };
  }
  atualizarTelas(pedidoId);
  return { ok: true };
}

export async function definirSituacaoPedido(entrada: { pedidoId: string; situacao: string }): Promise<ResultadoPedido> {
  const dados = situacaoPedidoSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, mensagem: "Dados inválidos." };
  const c = await equipe(["admin", "moderador"]);
  if ("erro" in c) return { ok: false, mensagem: c.erro ?? FALHA };
  const { pedidoId, situacao } = dados.data;

  try {
    const pedido = await lerPedido(c.db, pedidoId);
    if (!pedido) return { ok: false, mensagem: "Este pedido não existe mais." };
    let novo: { status: StatusPedido; detalhes: unknown };
    if (situacao === "resolvido") {
      const bloqueio = motivoParaNaoResolver(pedido.status);
      if (bloqueio) return { ok: false, mensagem: bloqueio };
      novo = {
        status: "concluida",
        detalhes: detalhesAoResolver(pedido.detalhes, { em: new Date().toISOString(), por: c.usuarioId, status_anterior: pedido.status }),
      };
    } else {
      if (pedido.status !== "concluida") return { ok: false, mensagem: "Este pedido não está marcado como resolvido." };
      novo = aoReabrir(pedido.detalhes);
    }
    if (!(await gravar(c.db, pedidoId, pedido.status, novo))) {
      return { ok: false, mensagem: "O pedido mudou enquanto você olhava. Atualize a página e tente de novo." };
    }
    await auditar(c.db, c.usuarioId, situacao === "resolvido" ? "resolver_pedido" : "reabrir_pedido", pedidoId, {
      status_anterior: pedido.status,
      status_novo: novo.status,
    });
  } catch (erro) {
    console.error("[equipe] situação do pedido", erro);
    return { ok: false, mensagem: FALHA };
  }
  atualizarTelas(pedidoId);
  return { ok: true };
}

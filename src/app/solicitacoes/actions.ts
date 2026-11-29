"use server";

import { z } from "zod";
import { demandaSchema } from "@/lib/ai/schema";
import { demandaParaLinha } from "@/lib/solicitacoes/mapear";
import { criarClienteServidor } from "@/lib/supabase/server";

const entradaSchema = z.object({
  demanda: demandaSchema,
  descricaoOriginal: z.string().trim().min(1).max(4000),
});

export type ResultadoPublicacao =
  | { ok: true; id: string }
  | { ok: false; motivo: "nao_configurado" | "login" | "invalido" | "erro"; mensagem: string };

export async function publicarSolicitacao(entrada: unknown): Promise<ResultadoPublicacao> {
  const dados = entradaSchema.safeParse(entrada);
  if (!dados.success) return { ok: false, motivo: "invalido", mensagem: "O pedido está incompleto. Revise e tente de novo." };

  const supabase = await criarClienteServidor();
  if (!supabase) {
    return { ok: false, motivo: "nao_configurado", mensagem: "A publicação de pedidos ainda não está configurada neste ambiente." };
  }

  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub;
  if (!usuarioId) return { ok: false, motivo: "login", mensagem: "Entre na sua conta para publicar o pedido." };

  // Nesta etapa o pedido sai pela organização pessoal; a escolha de organização vem depois.
  const [org, categorias, cidades] = await Promise.all([
    supabase.from("organizations").select("id").eq("criada_por", usuarioId).eq("tipo", "pessoal").single(),
    supabase.from("categories").select("id, nome, slug").eq("ativa", true),
    supabase.from("cities").select("id, nome").eq("ativa", true),
  ]);
  if (org.error || !org.data) {
    console.error("[publicar] organização pessoal não encontrada", org.error?.message);
    return { ok: false, motivo: "erro", mensagem: "Não encontramos sua conta. Saia e entre de novo." };
  }

  const linha = demandaParaLinha({
    demanda: dados.data.demanda,
    descricaoOriginal: dados.data.descricaoOriginal,
    organizacaoId: org.data.id,
    usuarioId,
    categorias: categorias.data ?? [],
    cidades: cidades.data ?? [],
  });

  const { data, error } = await supabase.from("requests").insert(linha).select("id").single();
  if (error || !data) {
    console.error("[publicar] falha ao gravar", error?.message);
    return { ok: false, motivo: "erro", mensagem: "Não foi possível publicar agora. Tente de novo." };
  }
  return { ok: true, id: data.id };
}

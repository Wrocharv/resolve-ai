"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { demandaSchema } from "@/lib/ai/schema";
import { normalizarTelefone } from "@/lib/atendimento/mensagens";
import { buscarPrestadoresAoPublicar } from "@/lib/convites/automatico";
import { mensagemCidade, rotuloCidade } from "@/lib/ibge/cidades";
import { CIDADES, garantirCidade } from "@/lib/ibge/servidor";
import { demandaParaLinha } from "@/lib/solicitacoes/mapear";
import { criarClienteServidor } from "@/lib/supabase/server";

const entradaSchema = z.object({
  demanda: demandaSchema,
  descricaoOriginal: z.string().trim().min(1).max(4000),
  whatsapp: z.string().max(40).optional(),
  /** Código IBGE escolhido no campo de cidade quando o pedido chegou sem cidade válida. */
  cidadeIbge: z.number().int().positive().optional(),
});

export type ResultadoPublicacao =
  | { ok: true; id: string }
  | { ok: false; motivo: "nao_configurado" | "login" | "whatsapp" | "cidade" | "invalido" | "erro"; mensagem: string };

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

  // O WhatsApp é obrigatório: é por ele que a equipe negocia com o cliente. Pedido uma vez, fica no perfil.
  if (dados.data.whatsapp !== undefined) {
    const telefone = normalizarTelefone(dados.data.whatsapp);
    if (!telefone) {
      return { ok: false, motivo: "whatsapp", mensagem: "WhatsApp inválido. Escreva com DDD, por exemplo (64) 99999-0000." };
    }
    const { error } = await supabase.from("profiles").update({ telefone }).eq("id", usuarioId);
    if (error) {
      console.error("[publicar] falha ao salvar o WhatsApp", error.message);
      return { ok: false, motivo: "erro", mensagem: "Não foi possível salvar seu WhatsApp. Tente de novo." };
    }
  } else {
    const { data: perfil } = await supabase.from("profiles").select("telefone").eq("id", usuarioId).maybeSingle();
    if (!perfil?.telefone) {
      return { ok: false, motivo: "whatsapp", mensagem: "Informe seu WhatsApp para a gente falar com você sobre o pedido." };
    }
  }

  // A cidade do pedido tem de existir na lista oficial do IBGE (Brasil inteiro).
  const demanda = { ...dados.data.demanda };
  let municipio = dados.data.cidadeIbge ? CIDADES.porCodigo(dados.data.cidadeIbge) : null;
  if (municipio) {
    const atual = CIDADES.doLocal(demanda.localizacao);
    if (atual.tipo !== "achou" || atual.municipio.id !== municipio.id) {
      // O bairro já informado é mantido; a cidade passa a ser a escolhida.
      const bairro = (demanda.localizacao ?? "").split(",").length > 1 ? demanda.localizacao!.split(",")[0].trim() : "";
      demanda.localizacao = bairro ? `${bairro}, ${rotuloCidade(municipio)}` : rotuloCidade(municipio);
    }
  } else {
    const r = CIDADES.doLocal(demanda.localizacao);
    if (r.tipo !== "achou") {
      return { ok: false, motivo: "cidade", mensagem: mensagemCidade(r) ?? "Informe a cidade do pedido." };
    }
    municipio = r.municipio;
  }
  try {
    await garantirCidade(municipio.id);
  } catch (e) {
    console.error("[publicar] falha ao registrar a cidade", municipio.id, e);
    return { ok: false, motivo: "erro", mensagem: "Não foi possível publicar agora. Tente de novo." };
  }

  // Nesta etapa o pedido sai pela organização pessoal; a escolha de organização vem depois.
  const [org, categorias] = await Promise.all([
    supabase.from("organizations").select("id").eq("criada_por", usuarioId).eq("tipo", "pessoal").single(),
    supabase.from("categories").select("id, nome, slug").eq("ativa", true),
  ]);
  if (org.error || !org.data) {
    console.error("[publicar] organização pessoal não encontrada", org.error?.message);
    return { ok: false, motivo: "erro", mensagem: "Não encontramos sua conta. Saia e entre de novo." };
  }

  const linha = {
    ...demandaParaLinha({
    demanda,
    descricaoOriginal: dados.data.descricaoOriginal,
    organizacaoId: org.data.id,
    usuarioId,
    categorias: categorias.data ?? [],
    cidades: [{ id: municipio.id, nome: municipio.nome }],
    }),
    city_id: municipio.id,
  };

  const { data, error } = await supabase.from("requests").insert(linha).select("id").single();
  if (error || !data) {
    console.error("[publicar] falha ao gravar", error?.message);
    return { ok: false, motivo: "erro", mensagem: "Não foi possível publicar agora. Tente de novo." };
  }
  // A busca de prestadores roda depois da resposta, sem atrasar o cliente.
  after(() => buscarPrestadoresAoPublicar(data.id));
  return { ok: true, id: data.id };
}

export type ResultadoAceite = { ok: true } | { ok: false; mensagem: string };

export async function aceitarProposta(propostaId: string, solicitacaoId: string): Promise<ResultadoAceite> {
  const ids = z.object({ p: z.uuid(), s: z.uuid() }).safeParse({ p: propostaId, s: solicitacaoId });
  if (!ids.success) return { ok: false, mensagem: "Proposta inválida." };

  const supabase = await criarClienteServidor();
  if (!supabase) return { ok: false, mensagem: "As propostas ainda não estão configuradas neste ambiente." };
  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para continuar." };

  const { error } = await supabase.rpc("aceitar_proposta", { p_proposta: ids.data.p });
  if (error) {
    console.error("[aceitar] falha", error.code, error.message);
    if (error.code === "22023") {
      return {
        ok: false,
        mensagem: /venceu/.test(error.message)
          ? "Esta proposta venceu. Peça ao fornecedor para enviar de novo."
          : "Esta proposta não pode mais ser aceita.",
      };
    }
    return { ok: false, mensagem: "Não foi possível aceitar a proposta agora. Tente de novo." };
  }
  revalidatePath(`/solicitacoes/${ids.data.s}`);
  return { ok: true };
}

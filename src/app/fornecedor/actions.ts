"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { cadastroFornecedorSchema, lerFormularioFornecedor } from "@/lib/fornecedores/schema";
import { garantirCidade } from "@/lib/ibge/servidor";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoCadastro = {
  ok: boolean;
  mensagem: string | null;
  erros?: Partial<Record<string, string>>;
  /** O que a pessoa digitou, para o formulário não se apagar após um erro. */
  valores?: ValoresFormulario;
};

export type ValoresFormulario = {
  pessoa: string;
  nomePublico: string;
  documento: string;
  telefone: string;
  emailContato: string;
  descricao: string;
  atendeEmergencia: boolean;
  categorias: string[];
  cidade: string;
  cidadeTexto: string;
  raioKm: string;
};

function valoresDigitados(f: FormData): ValoresFormulario {
  const texto = (k: string) => String(f.get(k) ?? "").slice(0, 1000);
  return {
    pessoa: texto("pessoa"),
    nomePublico: texto("nomePublico"),
    documento: texto("documento"),
    telefone: texto("telefone"),
    emailContato: texto("emailContato"),
    descricao: texto("descricao"),
    atendeEmergencia: f.get("atendeEmergencia") === "on",
    categorias: f.getAll("categorias").map(String).slice(0, 30),
    cidade: texto("cidade"),
    cidadeTexto: texto("cidadeTexto").slice(0, 80),
    raioKm: texto("raioKm"),
  };
}

export async function cadastrarFornecedor(_anterior: EstadoCadastro, formulario: FormData): Promise<EstadoCadastro> {
  const valores = valoresDigitados(formulario);
  const dados = cadastroFornecedorSchema.safeParse(lerFormularioFornecedor(formulario));
  if (!dados.success) {
    const campos = z.flattenError(dados.error).fieldErrors as Record<string, string[] | undefined>;
    const erros = Object.fromEntries(Object.entries(campos).map(([k, v]) => [k, v?.[0]]));
    return { ok: false, mensagem: "Revise os campos destacados.", erros, valores };
  }

  const supabase = await criarClienteServidor();
  if (!supabase) return { ok: false, mensagem: "O cadastro de fornecedores ainda não está configurado neste ambiente.", valores };

  const { data: sessao } = await supabase.auth.getClaims();
  if (!sessao?.claims?.sub) return { ok: false, mensagem: "Sua sessão expirou. Entre de novo para continuar.", valores };

  const d = dados.data;
  // Qualquer município do Brasil (lista do IBGE). Na primeira vez, a cidade entra na tabela de cidades.
  try {
    if (!(await garantirCidade(d.cidade))) {
      return { ok: false, mensagem: "Revise os campos destacados.", erros: { cidade: "Escolha a cidade na lista." }, valores };
    }
  } catch (erro) {
    console.error("[fornecedor] falha ao registrar a cidade", d.cidade, erro);
    return { ok: false, mensagem: "Não foi possível concluir o cadastro agora. Tente de novo.", valores };
  }

  const { error } = await supabase.rpc("cadastrar_fornecedor", {
    p_pessoa: d.pessoa,
    p_nome_publico: d.nomePublico,
    p_documento: d.documento,
    p_telefone: d.telefone,
    p_email_contato: d.emailContato ?? "",
    p_descricao: d.descricao ?? "",
    p_atende_emergencia: d.atendeEmergencia,
    p_categorias: d.categorias,
    p_cidade: d.cidade,
    p_raio_km: d.raioKm,
  });

  if (error) {
    if (error.code === "23505") {
      const documento = /documento/.test(error.message);
      return {
        ok: false,
        mensagem: documento
          ? "Este CPF ou CNPJ já tem cadastro. Se não foi você, fale com o suporte."
          : "Sua conta já tem um cadastro de fornecedor.",
        valores,
      };
    }
    console.error("[fornecedor] falha ao cadastrar", error.code, error.message);
    return { ok: false, mensagem: "Não foi possível concluir o cadastro agora. Tente de novo.", valores };
  }

  redirect("/fornecedor");
}

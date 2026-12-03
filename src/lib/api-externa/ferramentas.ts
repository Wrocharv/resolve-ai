import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import { permite, type Nivel } from "./acesso";

/**
 * Ferramentas da API externa. As mesmas definições servem à API REST
 * (/api/v1/<nome>) e ao conector MCP (/api/mcp), então as regras ficam num lugar só.
 *
 * Regra de dados pessoais: com a chave de Leitura não saem telefone, documento,
 * e-mail nem endereço. Escrita vê o endereço e o entregador do atendimento;
 * só Administrador vê documento e contatos dos fornecedores.
 */

export type Banco = SupabaseClient;

export class ErroFerramenta extends Error {
  constructor(
    public codigo: "nao_encontrado" | "entrada_invalida" | "sem_permissao_banco" | "falha_banco",
    mensagem: string,
  ) {
    super(mensagem);
  }
}

type Contexto = { nivel: Nivel };

export type Ferramenta<S extends z.ZodObject = z.ZodObject> = {
  nome: string;
  titulo: string;
  descricao: string;
  nivel: Nivel;
  /** Ferramentas que só leem podem ser chamadas com GET na API REST. */
  somenteLeitura: boolean;
  entrada: S;
  executar: (db: Banco, args: z.infer<S>, ctx: Contexto) => Promise<unknown>;
};

function definir<S extends z.ZodObject>(f: Ferramenta<S>): Ferramenta {
  return f as unknown as Ferramenta;
}

type ErroBanco = { code?: string; message: string } | null;

function falhou(error: ErroBanco): never {
  console.error("[api-externa] banco", error?.code, error?.message);
  if (error?.code === "42501") {
    throw new ErroFerramenta(
      "sem_permissao_banco",
      "O banco recusou esta ação. Confira se o SQL da API (api-externa-supabase.sql) foi aplicado no Supabase.",
    );
  }
  if (error?.code === "P0002") throw new ErroFerramenta("nao_encontrado", "Registro não encontrado.");
  if (error?.code === "22023" || error?.code === "23514") {
    throw new ErroFerramenta("entrada_invalida", error.message);
  }
  throw new ErroFerramenta("falha_banco", "Não foi possível falar com o banco agora. Tente de novo.");
}

const limite = z.number().int().min(1).max(100).default(20).describe("Quantos itens devolver (1 a 100).");
const STATUS_PEDIDO = ["rascunho", "publicada", "em_negociacao", "contratada", "concluida", "cancelada"] as const;
const STATUS_FORNECEDOR = ["em_analise", "aprovado", "recusado", "suspenso"] as const;
const STATUS_TAXA = ["pendente", "paga", "dispensada", "estornada"] as const;
const ETAPAS = ["aguardando", "negociando", "fechado", "em_entrega", "entregue", "perdido"] as const;

function escaparBusca(texto: string) {
  return texto.replace(/[\\%_]/g, (c) => `\\${c}`);
}

async function contar(db: Banco, tabela: string, coluna: string, valores: readonly string[]) {
  const pares = await Promise.all(
    valores.map(async (v) => {
      const { count, error } = await db.from(tabela).select("*", { count: "exact", head: true }).eq(coluna, v);
      if (error) falhou(error);
      return [v, count ?? 0] as const;
    }),
  );
  return Object.fromEntries(pares);
}

// ---------------------------------------------------------------------------
// Leitura
// ---------------------------------------------------------------------------

const resumo = definir({
  nome: "resumo",
  titulo: "Resumo do Resolve Aqui",
  descricao: "Números gerais: pedidos por situação, fornecedores por situação e taxas por situação.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({}),
  async executar(db) {
    const [pedidos, fornecedores, taxas] = await Promise.all([
      contar(db, "requests", "status", STATUS_PEDIDO),
      contar(db, "suppliers", "status", STATUS_FORNECEDOR),
      contar(db, "contact_fees", "status", STATUS_TAXA),
    ]);
    return { pedidos, fornecedores, taxas };
  },
});

const listarPedidos = definir({
  nome: "listar_pedidos",
  titulo: "Listar pedidos",
  descricao: "Lista os pedidos dos clientes, do mais novo para o mais antigo. Pode filtrar por situação e buscar no resumo.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({
    status: z.enum(STATUS_PEDIDO).optional().describe("Situação do pedido."),
    busca: z.string().trim().min(2).max(100).optional().describe("Texto para procurar no resumo do pedido."),
    limite,
  }),
  async executar(db, args) {
    let q = db
      .from("requests")
      .select(
        "id, resumo, tipo, status, urgencia, bairro, modalidade, orcamento_min, orcamento_max, prazo, publicada_em, created_at, categoria:categories(nome)",
      )
      .order("created_at", { ascending: false })
      .limit(args.limite);
    if (args.status) q = q.eq("status", args.status);
    if (args.busca) q = q.ilike("resumo", `%${escaparBusca(args.busca)}%`);
    const { data, error } = await q;
    if (error) falhou(error);
    return { pedidos: data ?? [] };
  },
});

const verPedido = definir({
  nome: "ver_pedido",
  titulo: "Ver um pedido",
  descricao: "Mostra um pedido completo: descrição, detalhes, propostas recebidas e o atendimento da equipe.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({ id: z.uuid().describe("Identificador do pedido.") }),
  async executar(db, args, ctx) {
    const { data: pedido, error } = await db
      .from("requests")
      .select(
        "id, resumo, descricao_original, tipo, status, urgencia, quantidade, quantidade_unidade, orcamento_min, orcamento_max, prazo, bairro, modalidade, detalhes, categoria_sugerida, publicada_em, created_at, updated_at, categoria:categories(nome)",
      )
      .eq("id", args.id)
      .maybeSingle();
    if (error) falhou(error);
    if (!pedido) throw new ErroFerramenta("nao_encontrado", "Pedido não encontrado.");

    const colunasAtendimento = permite(ctx.nivel, "escrita")
      ? "etapa, valor_fechado, observacoes, endereco_entrega, entregador_nome, entregador_telefone, taxa_entrega, fechado_em, saiu_em, entregue_em, updated_at"
      : "etapa, valor_fechado, taxa_entrega, fechado_em, saiu_em, entregue_em, updated_at";

    const [propostas, atendimento] = await Promise.all([
      db
        .from("proposals")
        .select("id, status, valor, prazo_dias, validade, descricao, condicoes_pagamento, created_at, fornecedor:suppliers(nome_publico)")
        .eq("request_id", args.id)
        .order("created_at", { ascending: true }),
      db.from("request_handling").select(colunasAtendimento).eq("request_id", args.id).maybeSingle(),
    ]);
    if (propostas.error) falhou(propostas.error);
    if (atendimento.error) falhou(atendimento.error);
    return { pedido, propostas: propostas.data ?? [], atendimento: atendimento.data ?? null };
  },
});

const listarFornecedores = definir({
  nome: "listar_fornecedores",
  titulo: "Listar fornecedores",
  descricao:
    "Lista os fornecedores cadastrados com categorias atendidas. Documento, telefone e e-mail só aparecem com a chave de Administrador.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({ status: z.enum(STATUS_FORNECEDOR).optional().describe("Situação do cadastro."), limite }),
  async executar(db, args, ctx) {
    const base =
      "id, nome_publico, pessoa, status, atende_emergencia, descricao, created_at, analisado_em, categorias:supplier_categories(categoria:categories(nome))";
    const colunas = permite(ctx.nivel, "admin") ? `${base}, documento, telefone, email_contato, motivo_status` : base;
    let q = db.from("suppliers").select(colunas).order("created_at", { ascending: false }).limit(args.limite);
    if (args.status) q = q.eq("status", args.status);
    const { data, error } = await q;
    if (error) falhou(error);
    return { fornecedores: data ?? [] };
  },
});

const listarCategorias = definir({
  nome: "listar_categorias",
  titulo: "Listar categorias",
  descricao: "Lista as categorias de serviço e produto do app, com a área de cada uma.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({ incluir_inativas: z.boolean().default(false).describe("Mostrar também as desligadas.") }),
  async executar(db, args) {
    let q = db.from("categories").select("id, slug, nome, ativa, area:category_areas(nome)").order("nome");
    if (!args.incluir_inativas) q = q.eq("ativa", true);
    const { data, error } = await q;
    if (error) falhou(error);
    return { categorias: data ?? [] };
  },
});

const listarTaxas = definir({
  nome: "listar_taxas",
  titulo: "Listar taxas de contato",
  descricao: "Lista as taxas que os fornecedores pagam para liberar o contato do cliente.",
  nivel: "leitura",
  somenteLeitura: true,
  entrada: z.object({ status: z.enum(STATUS_TAXA).optional().describe("Situação da taxa."), limite }),
  async executar(db, args) {
    let q = db
      .from("contact_fees")
      .select("id, status, valor, referencia_pagamento, pago_em, created_at, fornecedor:suppliers(nome_publico), pedido:requests(id, resumo)")
      .order("created_at", { ascending: false })
      .limit(args.limite);
    if (args.status) q = q.eq("status", args.status);
    const { data, error } = await q;
    if (error) falhou(error);
    return { taxas: data ?? [] };
  },
});

// ---------------------------------------------------------------------------
// Escrita
// ---------------------------------------------------------------------------

const atualizarAtendimento = definir({
  nome: "atualizar_atendimento",
  titulo: "Atualizar atendimento de um pedido",
  descricao:
    "Muda a etapa do atendimento da equipe num pedido (aguardando, negociando, fechado, em_entrega, entregue, perdido). Campos não enviados ficam como estavam.",
  nivel: "escrita",
  somenteLeitura: false,
  entrada: z.object({
    pedido_id: z.uuid().describe("Identificador do pedido."),
    etapa: z.enum(ETAPAS).describe("Nova etapa do atendimento."),
    valor_fechado: z.number().min(0).max(9_999_999).optional().describe("Valor combinado com o cliente, em reais."),
    observacoes: z.string().trim().max(2000).optional(),
    endereco_entrega: z.string().trim().max(300).optional(),
    entregador_nome: z.string().trim().max(120).optional(),
    entregador_telefone: z
      .string()
      .regex(/^[0-9]{10,11}$/, "Telefone com DDD, só números (10 ou 11 dígitos).")
      .optional(),
    taxa_entrega: z.number().min(0).max(99_999).optional().describe("Taxa de entrega, em reais."),
  }),
  async executar(db, args) {
    // A função do banco grava todos os campos de uma vez; juntamos com o que já existe
    // para que um campo não enviado não seja apagado.
    const { data: atual, error: erroAtual } = await db
      .from("request_handling")
      .select("observacoes, endereco_entrega, entregador_nome, entregador_telefone, taxa_entrega")
      .eq("request_id", args.pedido_id)
      .maybeSingle();
    if (erroAtual) falhou(erroAtual);
    const antes = (atual ?? {}) as Record<string, unknown>;
    const { error } = await db.rpc("salvar_atendimento", {
      p_request: args.pedido_id,
      p_etapa: args.etapa,
      p_valor_fechado: args.valor_fechado ?? null,
      p_observacoes: args.observacoes ?? antes.observacoes ?? null,
      p_endereco_entrega: args.endereco_entrega ?? antes.endereco_entrega ?? null,
      p_entregador_nome: args.entregador_nome ?? antes.entregador_nome ?? null,
      p_entregador_telefone: args.entregador_telefone ?? antes.entregador_telefone ?? null,
      p_taxa_entrega: args.taxa_entrega ?? antes.taxa_entrega ?? null,
    });
    if (error) falhou(error);
    return { ok: true, pedido_id: args.pedido_id, etapa: args.etapa };
  },
});

// ---------------------------------------------------------------------------
// Administrador
// ---------------------------------------------------------------------------

const situacaoFornecedor = definir({
  nome: "situacao_fornecedor",
  titulo: "Aprovar, recusar ou suspender fornecedor",
  descricao: "Muda a situação do cadastro de um fornecedor. Para recusar ou suspender, explique o motivo (o fornecedor vai ler).",
  nivel: "admin",
  somenteLeitura: false,
  entrada: z
    .object({
      fornecedor_id: z.uuid(),
      status: z.enum(["aprovado", "recusado", "suspenso"]),
      motivo: z.string().trim().max(500).optional().describe("Obrigatório para recusar ou suspender."),
    })
    .refine((d) => d.status === "aprovado" || (d.motivo?.length ?? 0) >= 5, {
      message: "Explique o motivo em poucas palavras. O fornecedor vai ler.",
      path: ["motivo"],
    }),
  async executar(db, args) {
    const { error } = await db.rpc("definir_situacao_fornecedor", {
      p_fornecedor: args.fornecedor_id,
      p_status: args.status,
      ...(args.motivo ? { p_motivo: args.motivo } : {}),
    });
    if (error) falhou(error);
    return { ok: true, fornecedor_id: args.fornecedor_id, status: args.status };
  },
});

const atualizarTaxa = definir({
  nome: "atualizar_taxa",
  titulo: "Marcar taxa como paga, dispensada ou estornada",
  descricao: "Registra o pagamento (ou dispensa, ou estorno) da taxa de contato de um fornecedor.",
  nivel: "admin",
  somenteLeitura: false,
  entrada: z.object({
    taxa_id: z.uuid(),
    status: z.enum(["paga", "dispensada", "estornada"]),
    referencia: z.string().trim().max(200).optional().describe("Ex.: código do Pix ou observação."),
  }),
  async executar(db, args) {
    const { error } = await db.rpc("atualizar_taxa_contato", {
      p_taxa: args.taxa_id,
      p_status: args.status,
      ...(args.referencia ? { p_referencia: args.referencia } : {}),
    });
    if (error) falhou(error);
    return { ok: true, taxa_id: args.taxa_id, status: args.status };
  },
});

const ativarCategoria = definir({
  nome: "ativar_categoria",
  titulo: "Ligar ou desligar uma categoria",
  descricao: "Liga ou desliga uma categoria no app. Categoria desligada some das opções para os clientes.",
  nivel: "admin",
  somenteLeitura: false,
  entrada: z.object({ categoria_id: z.number().int().positive(), ativa: z.boolean() }),
  async executar(db, args) {
    const { data, error } = await db
      .from("categories")
      .update({ ativa: args.ativa })
      .eq("id", args.categoria_id)
      .select("id, nome, ativa")
      .maybeSingle();
    if (error) falhou(error);
    if (!data) throw new ErroFerramenta("nao_encontrado", "Categoria não encontrada.");
    return { ok: true, categoria: data };
  },
});

const verAuditoria = definir({
  nome: "ver_auditoria",
  titulo: "Ver histórico de ações",
  descricao: "Mostra as últimas ações registradas (pelo painel da equipe e pela API), da mais nova para a mais antiga.",
  nivel: "admin",
  somenteLeitura: true,
  entrada: z.object({ entidade: z.string().trim().max(60).optional().describe("Ex.: suppliers, contact_fees, api."), limite }),
  async executar(db, args) {
    let q = db
      .from("audit_logs")
      .select("id, actor_id, acao, entidade, entidade_id, dados, created_at")
      .order("id", { ascending: false })
      .limit(args.limite);
    if (args.entidade) q = q.eq("entidade", args.entidade);
    const { data, error } = await q;
    if (error) falhou(error);
    return { acoes: data ?? [] };
  },
});

export const FERRAMENTAS: Ferramenta[] = [
  resumo,
  listarPedidos,
  verPedido,
  listarFornecedores,
  listarCategorias,
  listarTaxas,
  atualizarAtendimento,
  situacaoFornecedor,
  atualizarTaxa,
  ativarCategoria,
  verAuditoria,
];

export function ferramentasDoNivel(nivel: Nivel) {
  return FERRAMENTAS.filter((f) => permite(nivel, f.nivel));
}

export function acharFerramenta(nome: string) {
  return FERRAMENTAS.find((f) => f.nome === nome) ?? null;
}

export type ResultadoExecucao =
  | { ok: true; dados: unknown }
  | {
      ok: false;
      status: number;
      codigo: string;
      mensagem: string;
      detalhes?: Record<string, string[] | undefined>;
    };

/**
 * Confere nível e entrada, executa e registra no histórico as ações que mudam dados.
 * Quem chama já validou a chave e criou o cliente do banco.
 */
export async function executarFerramenta(
  db: Banco,
  nome: string,
  argumentos: unknown,
  nivel: Nivel,
): Promise<ResultadoExecucao> {
  const f = acharFerramenta(nome);
  if (!f) return { ok: false, status: 404, codigo: "ferramenta_desconhecida", mensagem: `Não existe a ferramenta "${nome}".` };
  if (!permite(nivel, f.nivel)) {
    return {
      ok: false,
      status: 403,
      codigo: "nivel_insuficiente",
      mensagem: `Esta ação pede a chave de ${f.nivel === "admin" ? "Administrador" : "Escrita"}.`,
    };
  }
  const args = f.entrada.safeParse(argumentos ?? {});
  if (!args.success) {
    return {
      ok: false,
      status: 400,
      codigo: "entrada_invalida",
      mensagem: args.error.issues[0]?.message ?? "Confira os dados enviados.",
      detalhes: z.flattenError(args.error).fieldErrors as Record<string, string[] | undefined>,
    };
  }
  try {
    const dados = await f.executar(db, args.data, { nivel });
    if (!f.somenteLeitura) {
      const { error } = await db.from("audit_logs").insert({
        acao: `api:${f.nome}`,
        entidade: "api",
        entidade_id: null,
        dados: { nivel, argumentos: args.data },
      });
      if (error) console.error("[api-externa] auditoria", error.code, error.message);
    }
    return { ok: true, dados };
  } catch (e) {
    if (e instanceof ErroFerramenta) {
      const status = { nao_encontrado: 404, entrada_invalida: 400, sem_permissao_banco: 409, falha_banco: 502 }[e.codigo];
      return { ok: false, status, codigo: e.codigo, mensagem: e.message };
    }
    console.error("[api-externa] erro inesperado", e);
    return { ok: false, status: 500, codigo: "erro_interno", mensagem: "Algo deu errado. Tente de novo." };
  }
}

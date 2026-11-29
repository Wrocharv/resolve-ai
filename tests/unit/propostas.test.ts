import { beforeEach, describe, expect, it, vi } from "vitest";
import { linkWhatsApp, telefoneFormatado, textoOrcamento } from "@/lib/propostas/formato";
import { dataDaquiA, destaques, lerFormularioProposta, lerValorEmReais, propostaSchema, textoPrazo } from "@/lib/propostas/schema";

describe("lerValorEmReais", () => {
  it("entende os jeitos comuns de escrever dinheiro", () => {
    expect(lerValorEmReais("450")).toBe(450);
    expect(lerValorEmReais("450,50")).toBe(450.5);
    expect(lerValorEmReais("R$ 1.234,56")).toBe(1234.56);
    expect(lerValorEmReais("1.200")).toBe(1200);
    expect(lerValorEmReais("1234.5")).toBe(1234.5);
  });
  it("recusa o que não é valor", () => {
    expect(lerValorEmReais("")).toBeNull();
    expect(lerValorEmReais("quinhentos")).toBeNull();
    expect(lerValorEmReais("10,999")).toBeNull();
  });
});

describe("utilidades de proposta", () => {
  it("calcula a validade no fuso de Brasília", () => {
    expect(dataDaquiA(7, new Date("2026-11-30T02:00:00Z"))).toBe("2026-12-06");
    expect(dataDaquiA(0, new Date("2026-11-29T15:00:00Z"))).toBe("2026-11-29");
  });
  it("destaca menor preço e mais rápido só quando há o que comparar", () => {
    const m = destaques([
      { id: "a", status: "enviada", valor: 450, prazo_dias: 3 },
      { id: "b", status: "enviada", valor: 500, prazo_dias: 0 },
      { id: "c", status: "retirada", valor: 10, prazo_dias: 0 },
    ]);
    expect(m.get("a")).toEqual(["Menor preço"]);
    expect(m.get("b")).toEqual(["Mais rápido"]);
    expect(m.has("c")).toBe(false);
    expect(destaques([{ id: "a", status: "enviada", valor: 1, prazo_dias: 1 }]).size).toBe(0);
  });
  it("formata prazo, orçamento, telefone e WhatsApp", () => {
    expect(textoPrazo(0)).toBe("No mesmo dia");
    expect(textoPrazo(1)).toBe("Em 1 dia");
    expect(textoPrazo(5)).toBe("Em 5 dias");
    expect(textoOrcamento(null, 600)).toMatch(/^Até R\$\s600,00$/);
    expect(telefoneFormatado("64999990000")).toBe("(64) 99999-0000");
    expect(linkWhatsApp("64999990000")).toBe("https://wa.me/5564999990000");
  });
});

const OP = "00000000-0000-4000-8000-000000000001";
function formulario(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}
const valido = { oportunidadeId: OP, valor: "450,00", prazoDias: "2", validadeDias: "7", descricao: "Troca do relé com garantia", condicoes: "" };

describe("propostaSchema", () => {
  it("normaliza a proposta", () => {
    expect(propostaSchema.parse(lerFormularioProposta(formulario(valido)))).toMatchObject({
      valor: 450,
      prazoDias: 2,
      validadeDias: 7,
      condicoes: null,
    });
  });
  it("aponta os campos errados", () => {
    const r = propostaSchema.safeParse(lerFormularioProposta(formulario({ ...valido, valor: "abc", prazoDias: "-1", descricao: "curto" })));
    expect(r.error!.issues.map((i) => i.path[0])).toEqual(expect.arrayContaining(["valor", "prazoDias", "descricao"]));
  });
});

// ---------------------------------------------------------------- ações
const chamadas: { tabela: string; op: string; dados?: unknown }[] = [];
let existente: { id: string } | null = null;
let erroGravar: { code: string; message: string } | null = null;
let erroRpc: { code: string; message: string } | null = null;
const rpc = vi.fn(async () => ({ data: null, error: erroRpc }));

function consulta(tabela: string) {
  const q = {
    select: () => q,
    eq: () => q,
    maybeSingle: async () => ({ data: existente, error: null }),
    insert: (dados: unknown) => {
      chamadas.push({ tabela, op: "insert", dados });
      return Promise.resolve({ error: erroGravar });
    },
    update: (dados: unknown) => {
      chamadas.push({ tabela, op: "update", dados });
      return { eq: () => Promise.resolve({ error: erroGravar }) };
    },
  };
  return q;
}

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => ({
    auth: { getClaims: async () => ({ data: { claims: { sub: "user-1" } } }) },
    from: (t: string) => consulta(t),
    rpc,
  }),
}));

const { enviarProposta } = await import("@/app/fornecedor/oportunidades/actions");
const { aceitarProposta } = await import("@/app/solicitacoes/actions");
const inicial = { ok: false, mensagem: null };

describe("enviarProposta", () => {
  beforeEach(() => {
    chamadas.length = 0;
    existente = null;
    erroGravar = null;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("insere só a oportunidade e os campos da proposta (o banco liga ao pedido)", async () => {
    const r = await enviarProposta(inicial, formulario(valido));
    expect(r.ok).toBe(true);
    expect(chamadas[0]).toMatchObject({ tabela: "proposals", op: "insert" });
    const dados = chamadas[0].dados as Record<string, unknown>;
    expect(dados).toMatchObject({ opportunity_id: OP, valor: 450, prazo_dias: 2, descricao: "Troca do relé com garantia", condicoes_pagamento: null });
    expect(dados).not.toHaveProperty("request_id");
    expect(dados).not.toHaveProperty("supplier_id");
    expect(dados.validade).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it("ajusta a proposta que já existe", async () => {
    existente = { id: "prop-1" };
    const r = await enviarProposta(inicial, formulario(valido));
    expect(r.mensagem).toBe("Proposta atualizada.");
    expect(chamadas[0].op).toBe("update");
  });

  it("explica quando o pedido fechou", async () => {
    erroGravar = { code: "22023", message: "o pedido não recebe mais propostas" };
    const r = await enviarProposta(inicial, formulario(valido));
    expect(r).toMatchObject({ ok: false, mensagem: "Este pedido não recebe mais propostas." });
  });

  it("devolve erros por campo sem gravar", async () => {
    const r = await enviarProposta(inicial, formulario({ ...valido, valor: "" }));
    expect(r.erros?.valor).toBeDefined();
    expect(r.valores?.descricao).toBe("Troca do relé com garantia");
    expect(chamadas).toHaveLength(0);
  });
});

describe("aceitarProposta", () => {
  const P = "00000000-0000-4000-8000-0000000000a1";
  const S = "00000000-0000-4000-8000-0000000000b1";
  beforeEach(() => {
    rpc.mockClear();
    erroRpc = null;
  });

  it("chama o banco e confirma", async () => {
    expect(await aceitarProposta(P, S)).toEqual({ ok: true });
    expect(rpc).toHaveBeenCalledWith("aceitar_proposta", { p_proposta: P });
  });
  it("recusa ids inválidos sem chamar o banco", async () => {
    expect(await aceitarProposta("x", S)).toMatchObject({ ok: false });
    expect(rpc).not.toHaveBeenCalled();
  });
  it("avisa proposta vencida", async () => {
    erroRpc = { code: "22023", message: "a proposta venceu" };
    expect(await aceitarProposta(P, S)).toEqual({ ok: false, mensagem: "Esta proposta venceu. Peça ao fornecedor para enviar de novo." });
  });
});

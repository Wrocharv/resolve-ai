import { beforeEach, describe, expect, it, vi } from "vitest";
import { cnpjValido, cpfValido, documentoMascarado } from "@/lib/fornecedores/documento";
import { cadastroFornecedorSchema, lerFormularioFornecedor } from "@/lib/fornecedores/schema";

describe("documentos", () => {
  it("valida CPF pelos dígitos verificadores", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("123")).toBe(false);
  });

  it("valida CNPJ pelos dígitos verificadores", () => {
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
    expect(cnpjValido("00.000.000/0000-00")).toBe(false);
  });

  it("mascara o documento", () => {
    expect(documentoMascarado("52998224725")).toBe("***.982.***-25");
    expect(documentoMascarado("11222333000181")).toBe("**.222.***/0001-**");
  });
});

function formulario(campos: Record<string, string | string[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) for (const x of [v].flat()) f.append(k, x);
  return f;
}

const valido = {
  pessoa: "fisica",
  nomePublico: " João Eletricista ",
  documento: "529.982.247-25",
  telefone: "(64) 99999-0000",
  emailContato: "",
  descricao: "",
  categorias: ["1", "2"],
  cidade: "5218805",
  raioKm: "20",
  declaracao: "on",
};

describe("cadastroFornecedorSchema", () => {
  it("normaliza um cadastro válido", () => {
    const r = cadastroFornecedorSchema.parse(lerFormularioFornecedor(formulario(valido)));
    expect(r).toMatchObject({
      nomePublico: "João Eletricista",
      documento: "52998224725",
      telefone: "64999990000",
      emailContato: null,
      descricao: null,
      atendeEmergencia: false,
      categorias: [1, 2],
      cidade: 5218805,
      raioKm: 20,
    });
  });

  it("recusa CPF inválido, CNPJ no lugar de CPF e falta de categoria", () => {
    const r = cadastroFornecedorSchema.safeParse(
      lerFormularioFornecedor(formulario({ ...valido, documento: "11.222.333/0001-81", categorias: [] })),
    );
    expect(r.success).toBe(false);
    const campos = r.error!.issues.map((i) => i.path[0]);
    expect(campos).toContain("documento");
    expect(campos).toContain("categorias");
  });

  it("exige a declaração e um raio da lista", () => {
    const { declaracao: _, ...semDeclaracao } = valido;
    void _;
    const r = cadastroFornecedorSchema.safeParse(lerFormularioFornecedor(formulario({ ...semDeclaracao, raioKm: "7" })));
    const campos = r.error!.issues.map((i) => i.path[0]);
    expect(campos).toEqual(expect.arrayContaining(["declaracao", "raioKm"]));
  });

  it("aceita empresa com CNPJ", () => {
    const r = cadastroFornecedorSchema.safeParse(
      lerFormularioFornecedor(formulario({ ...valido, pessoa: "juridica", documento: "11222333000181" })),
    );
    expect(r.success).toBe(true);
  });
});

// ---------------------------------------------------------------- ação
const rpc = vi.fn();
let claims: { sub: string } | null = { sub: "user-1" };
let configurado = true;
const redirect = vi.fn(() => {
  throw new Error("NEXT_REDIRECT");
});
vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => (redirect as (...x: unknown[]) => never)(...a) }));
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () =>
    configurado ? { auth: { getClaims: async () => ({ data: claims ? { claims } : null }) }, rpc } : null,
}));

vi.mock("@/lib/supabase/servico", () => ({
  criarClienteServico: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 1, ativa: true }, error: null }) }) }) }),
  }),
}));
const { cadastrarFornecedor } = await import("@/app/fornecedor/actions");
const inicial = { ok: false, mensagem: null };

describe("cadastrarFornecedor", () => {
  beforeEach(() => {
    rpc.mockReset();
    rpc.mockResolvedValue({ data: "sup-1", error: null });
    redirect.mockClear();
    claims = { sub: "user-1" };
    configurado = true;
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  it("envia os dados limpos ao banco e abre a área do fornecedor", async () => {
    await expect(cadastrarFornecedor(inicial, formulario(valido))).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).toHaveBeenCalledWith("cadastrar_fornecedor", {
      p_pessoa: "fisica",
      p_nome_publico: "João Eletricista",
      p_documento: "52998224725",
      p_telefone: "64999990000",
      p_email_contato: "",
      p_descricao: "",
      p_atende_emergencia: false,
      p_categorias: [1, 2],
      p_cidade: 5218805,
      p_raio_km: 20,
    });
    expect(redirect).toHaveBeenCalledWith("/fornecedor");
  });

  it("devolve os erros por campo e mantém o que foi digitado", async () => {
    const r = await cadastrarFornecedor(inicial, formulario({ ...valido, documento: "123" }));
    expect(r.erros?.documento).toContain("CPF inválido");
    expect(r.valores?.nomePublico).toBe(" João Eletricista ");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("recusa código de cidade que não existe no IBGE, sem gravar", async () => {
    const r = await cadastrarFornecedor(inicial, formulario({ ...valido, cidade: "1234567" }));
    expect(r.erros?.cidade).toBe("Escolha a cidade na lista.");
    expect(rpc).not.toHaveBeenCalled();
  });

  it("aceita fornecedor de qualquer cidade do Brasil (Goiânia)", async () => {
    await expect(cadastrarFornecedor(inicial, formulario({ ...valido, cidade: "5208707" }))).rejects.toThrow("NEXT_REDIRECT");
    expect(rpc).toHaveBeenCalledWith("cadastrar_fornecedor", expect.objectContaining({ p_cidade: 5208707 }));
  });

  it("explica documento já cadastrado", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: 'duplicate key value violates unique constraint "suppliers_documento_key"' } });
    const r = await cadastrarFornecedor(inicial, formulario(valido));
    expect(r.mensagem).toContain("já tem cadastro");
  });

  it("não mostra o erro técnico do banco", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "42501", message: "permission denied for table suppliers" } });
    const r = await cadastrarFornecedor(inicial, formulario(valido));
    expect(r.mensagem).toBe("Não foi possível concluir o cadastro agora. Tente de novo.");
  });

  it("pede login quando a sessão expirou", async () => {
    claims = null;
    const r = await cadastrarFornecedor(inicial, formulario(valido));
    expect(r.mensagem).toContain("Entre de novo");
  });

  it("avisa quando o Supabase não está configurado", async () => {
    configurado = false;
    const r = await cadastrarFornecedor(inicial, formulario(valido));
    expect(r.mensagem).toContain("não está configurado");
  });
});

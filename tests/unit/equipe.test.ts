import { describe, expect, it } from "vitest";
import {
  FILTROS_FORNECEDOR,
  FILTROS_TAXA,
  lerFiltro,
  situacaoFornecedorSchema,
  situacaoTaxaSchema,
} from "@/lib/equipe/schema";
import { documentoFormatado } from "@/lib/fornecedores/documento";

const id = "00000000-0000-4000-8000-000000000001";

describe("painel da equipe", () => {
  it("lê o filtro da URL e volta para o que pede ação", () => {
    expect(lerFiltro(FILTROS_FORNECEDOR, "aprovado")).toBe("aprovado");
    expect(lerFiltro(FILTROS_FORNECEDOR, "qualquer")).toBe("em_analise");
    expect(lerFiltro(FILTROS_FORNECEDOR, undefined)).toBe("em_analise");
    expect(lerFiltro(FILTROS_TAXA, ["paga"])).toBe("pendente");
    expect(lerFiltro(FILTROS_TAXA, "todas")).toBe("todas");
  });

  it("aprovar não pede motivo; recusar e suspender pedem", () => {
    expect(situacaoFornecedorSchema.safeParse({ fornecedorId: id, status: "aprovado" }).success).toBe(true);
    const r = situacaoFornecedorSchema.safeParse({ fornecedorId: id, status: "recusado", motivo: "  " });
    expect(r.success).toBe(false);
    expect(r.error?.issues[0]?.message).toMatch(/motivo/);
    expect(
      situacaoFornecedorSchema.safeParse({ fornecedorId: id, status: "suspenso", motivo: "Documento ilegível" })
        .success,
    ).toBe(true);
    expect(situacaoFornecedorSchema.safeParse({ fornecedorId: id, status: "em_analise" }).success).toBe(false);
    expect(situacaoFornecedorSchema.safeParse({ fornecedorId: "x", status: "aprovado" }).success).toBe(false);
  });

  it("taxa só vai para paga, dispensada ou estornada", () => {
    expect(situacaoTaxaSchema.safeParse({ taxaId: id, status: "paga", referencia: "Pix 123" }).success).toBe(true);
    expect(situacaoTaxaSchema.safeParse({ taxaId: id, status: "pendente" }).success).toBe(false);
    expect(situacaoTaxaSchema.safeParse({ taxaId: id, status: "paga", referencia: "x".repeat(201) }).success).toBe(
      false,
    );
  });

  it("mostra o documento completo com pontuação", () => {
    expect(documentoFormatado("52998224725")).toBe("529.982.247-25");
    expect(documentoFormatado("11222333000181")).toBe("11.222.333/0001-81");
  });
});

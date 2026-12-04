import { describe, expect, it, vi } from "vitest";
import { CIDADES, garantirCidade, listaCompacta } from "@/lib/ibge/servidor";

describe("lista oficial de municípios (IBGE)", () => {
  it("tem os 5.571 municípios dos 27 estados", () => {
    const lista = listaCompacta();
    expect(lista.length).toBe(5571);
    expect(new Set(lista.map((m) => m[2])).size).toBe(27);
  });

  it("acha cidade com ou sem acento, com UF em vários formatos", () => {
    expect(CIDADES.lerRotulo("Quirinópolis - GO")).toMatchObject({ tipo: "achou", municipio: { id: 5218508 } });
    expect(CIDADES.lerRotulo("quirinopolis")).toMatchObject({ tipo: "achou", municipio: { id: 5218508 } });
    expect(CIDADES.lerRotulo("São Paulo/SP")).toMatchObject({ tipo: "achou", municipio: { id: 3550308 } });
    expect(CIDADES.lerRotulo("Alta Floresta D'Oeste - RO")).toMatchObject({ tipo: "achou", municipio: { uf: "RO" } });
  });

  it("nome repetido em vários estados pede a UF", () => {
    const r = CIDADES.lerRotulo("Bom Jesus");
    expect(r.tipo).toBe("ambigua");
    expect(CIDADES.lerRotulo("Bom Jesus - SC")).toMatchObject({ tipo: "achou", municipio: { uf: "SC" } });
  });

  it("lê a cidade dentro do local e não confunde rua com cidade", () => {
    expect(CIDADES.doLocal("Centro, Rio Verde - GO")).toMatchObject({ municipio: { id: 5218805 } });
    expect(CIDADES.doLocal("Rua Rio Verde, Quirinópolis - GO")).toMatchObject({ municipio: { id: 5218508 } });
    expect(CIDADES.doLocal("Setor Bueno, Goiânia")).toMatchObject({ municipio: { id: 5208707 } });
    expect(CIDADES.doLocal("Centro")).toEqual({ tipo: "sem_cidade" });
    expect(CIDADES.doLocal("Cidade Inventada - GO").tipo).toBe("nao_achou");
    expect(CIDADES.doLocal(null)).toEqual({ tipo: "sem_cidade" });
  });
});

function clienteFalso(existente: { id: number; ativa: boolean } | null) {
  const gravado: { tabela: string; acao: string; dados: unknown }[] = [];
  const from = (tabela: string) => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: existente, error: null }) }) }),
    upsert: async (dados: unknown) => {
      gravado.push({ tabela, acao: "upsert", dados });
      return { error: null };
    },
    update: (dados: unknown) => ({
      eq: async () => {
        gravado.push({ tabela, acao: "update", dados });
        return { error: null };
      },
    }),
  });
  return { gravado, cliente: { from } };
}

describe("garantirCidade (cidade entra no banco na primeira vez que alguém usa)", () => {
  it("cria estado e cidade com o centro aproximado", async () => {
    const { gravado, cliente } = clienteFalso(null);
    const m = await garantirCidade(3509502, { criarClienteServico: () => cliente as never });
    expect(m?.nome).toBe("Campinas");
    expect(gravado[0]).toMatchObject({ tabela: "states", dados: { id: 35, sigla: "SP", nome: "São Paulo" } });
    expect(gravado[1]).toMatchObject({ tabela: "cities", dados: { id: 3509502, state_id: 35, nome: "Campinas", ativa: true } });
    expect((gravado[1].dados as { centro: string }).centro).toMatch(/^SRID=4326;POINT\(-47\.\d+ -22\.\d+\)$/);
  });

  it("não grava nada se a cidade já está ativa; ativa se estava desligada", async () => {
    const ativa = clienteFalso({ id: 5218805, ativa: true });
    await garantirCidade(5218805, { criarClienteServico: () => ativa.cliente as never });
    expect(ativa.gravado).toHaveLength(0);
    const desligada = clienteFalso({ id: 5218805, ativa: false });
    await garantirCidade(5218805, { criarClienteServico: () => desligada.cliente as never });
    expect(desligada.gravado).toEqual([{ tabela: "cities", acao: "update", dados: { ativa: true } }]);
  });

  it("código que não é do IBGE não grava nada", async () => {
    const criar = vi.fn();
    expect(await garantirCidade(1234567, { criarClienteServico: criar })).toBeNull();
    expect(criar).not.toHaveBeenCalled();
  });
});

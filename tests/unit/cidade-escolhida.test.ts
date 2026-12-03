import { describe, expect, it, vi } from "vitest";
import { buscarPrestadoresAoPublicar } from "@/lib/convites/automatico";
import { cidadeDaBusca, cidadeDoLocal, cidadeForaDaArea } from "@/lib/solicitacoes/local";
import { encontrarCidade } from "@/lib/solicitacoes/mapear";

const CIDADES = [{ id: 5218805, nome: "Rio Verde" }];
const RV = { cidade: "Rio Verde", cidade_lat: -17.79, cidade_lng: -50.92 };
const SEM_CIDADE = { cidade: null, cidade_lat: null, cidade_lng: null };

describe("cidadeDoLocal", () => {
  it("lê a cidade nos formatos comuns, com ou sem acento", () => {
    expect(cidadeDoLocal("Quirinópolis - GO")).toEqual({ nome: "Quirinópolis", uf: "GO" });
    expect(cidadeDoLocal("Centro, Quirinopolis - GO")).toEqual({ nome: "Quirinopolis", uf: "GO" });
    expect(cidadeDoLocal("Quirinópolis/GO")).toEqual({ nome: "Quirinópolis", uf: "GO" });
    expect(cidadeDoLocal("Quirinópolis, GO")).toEqual({ nome: "Quirinópolis", uf: "GO" });
    expect(cidadeDoLocal("Bairro Popular, Rio Verde - GO")).toEqual({ nome: "Rio Verde", uf: "GO" });
  });

  it("bairro solto não vira cidade", () => {
    expect(cidadeDoLocal("Centro")).toBeNull();
    expect(cidadeDoLocal("")).toBeNull();
    expect(cidadeDoLocal(null)).toBeNull();
  });
});

describe("encontrarCidade respeita a cidade escrita", () => {
  it("Quirinópolis não vira Rio Verde, nem com rua chamada Rio Verde", () => {
    expect(encontrarCidade("Quirinópolis - GO", CIDADES)).toBeNull();
    expect(encontrarCidade("Rua Rio Verde, Quirinópolis - GO", CIDADES)).toBeNull();
  });

  it("Rio Verde continua reconhecida, com acento ou maiúscula diferente", () => {
    expect(encontrarCidade("Centro, RIO VERDE - GO", CIDADES)).toBe(5218805);
    expect(encontrarCidade("Centro, Rio Verde", CIDADES)).toBe(5218805);
  });
});

describe("cidadeDaBusca (Google Maps dos convites)", () => {
  it("pedido de Rio Verde busca em Rio Verde com o centro da cidade", () => {
    expect(cidadeDaBusca(RV, "Centro, Rio Verde - GO")).toEqual({ cidade: "Rio Verde, GO", lat: -17.79, lng: -50.92 });
  });

  it("pedido de Quirinópolis busca em Quirinópolis, sem coordenadas de Rio Verde", () => {
    expect(cidadeDaBusca(SEM_CIDADE, "Quirinópolis - GO")).toEqual({ cidade: "Quirinópolis, GO", lat: null, lng: null });
  });

  it("sem cidade nenhuma, fica a cidade padrão do piloto", () => {
    expect(cidadeDaBusca(SEM_CIDADE, null).cidade).toBe("Rio Verde, GO");
  });
});

describe("cidadeForaDaArea (aviso ao cliente)", () => {
  it("avisa quando a cidade pedida não tem fornecedores", () => {
    expect(cidadeForaDaArea(null, "Quirinópolis - GO", ["Rio Verde"])).toEqual({ nome: "Quirinópolis", uf: "GO" });
    expect(cidadeForaDaArea(null, "Jataí - GO", ["Rio Verde"])?.nome).toBe("Jataí");
  });

  it("não avisa em cidade atendida nem quando não dá para saber a cidade", () => {
    expect(cidadeForaDaArea("Rio Verde", "Centro, Rio Verde - GO", ["Rio Verde"])).toBeNull();
    expect(cidadeForaDaArea(null, "rio verde - go", ["Rio Verde"])).toBeNull();
    expect(cidadeForaDaArea(null, "Centro", ["Rio Verde"])).toBeNull();
  });
});

describe("busca automática ao publicar um pedido de outra cidade", () => {
  it("procura 'tinta em Quirinópolis, GO', não em Rio Verde", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "k");
    const pedido = { request_id: "p2", resumo: "Tinta", categoria: "Tintas", termo_sugerido: "loja de tintas", ...SEM_CIDADE };
    const rpc = vi.fn(async (nome: string) =>
      nome === "painel_convites" ? { data: [pedido], error: null } : { data: 1, error: null },
    );
    const maybeSingle = vi.fn(async () => ({ data: { detalhes: { localizacao_informada: "Quirinópolis - GO" } }, error: null }));
    const from = vi.fn(() => ({ select: () => ({ eq: () => ({ maybeSingle }) }) }));
    const buscar = vi.fn().mockResolvedValue([]);
    const r = await buscarPrestadoresAoPublicar("p2", {
      criarClienteServico: () => ({ rpc, from }) as never,
      buscarNoGoogle: buscar,
    });
    expect(r).toEqual({ feito: true, encontrados: 0 });
    expect(buscar).toHaveBeenCalledWith({ termo: "loja de tintas", cidade: "Quirinópolis, GO", lat: null, lng: null });
    vi.unstubAllEnvs();
  });
});

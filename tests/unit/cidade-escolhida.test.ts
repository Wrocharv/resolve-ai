import { describe, expect, it, vi } from "vitest";
import { buscarPrestadoresAoPublicar } from "@/lib/convites/automatico";
import { cidadeDaBusca, cidadeDoLocal, cidadeForaDaArea } from "@/lib/solicitacoes/local";
import { encontrarCidade } from "@/lib/solicitacoes/mapear";
import { ufDe } from "@/lib/ibge/servidor";
import { montarRespostas } from "@/lib/demanda-format";
import { soDaCidade } from "@/lib/convites/ranking";
import { buscarNoGoogle } from "@/lib/convites/google";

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
    expect(cidadeDaBusca(RV, "Centro, Rio Verde - GO", ufDe)).toEqual({ cidade: "Rio Verde, GO", lat: -17.79, lng: -50.92 });
  });

  it("a UF vem do IBGE, não de um estado fixo", () => {
    const goiania = { cidade: "Goiânia", cidade_lat: -16.68, cidade_lng: -49.25 };
    expect(cidadeDaBusca(goiania, null, ufDe)?.cidade).toBe("Goiânia, GO");
    const campinas = { cidade: "Campinas", cidade_lat: -22.9, cidade_lng: -47.06 };
    expect(cidadeDaBusca(campinas, null, ufDe)?.cidade).toBe("Campinas, SP");
    // Bom Jesus existe em 5 estados: vale a mais perto do centro gravado (Bom Jesus - PI).
    const bomJesus = { cidade: "Bom Jesus", cidade_lat: -9.07, cidade_lng: -44.36 };
    expect(cidadeDaBusca(bomJesus, null, ufDe)?.cidade).toBe("Bom Jesus, PI");
    expect(cidadeDaBusca(SEM_CIDADE, "Centro, Curitiba", ufDe)?.cidade).toBe("Curitiba, PR");
  });

  it("pedido de Quirinópolis busca em Quirinópolis, sem coordenadas de Rio Verde", () => {
    expect(cidadeDaBusca(SEM_CIDADE, "Quirinópolis - GO", ufDe)).toEqual({ cidade: "Quirinópolis, GO", lat: null, lng: null });
  });

  it("sem cidade nenhuma, não busca (nada de cidade padrão)", () => {
    expect(cidadeDaBusca(SEM_CIDADE, null, ufDe)).toBeNull();
    expect(cidadeDaBusca(SEM_CIDADE, "Centro", ufDe)).toBeNull();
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

describe("resposta do campo de local (cidade e depois bairro)", () => {
  it("o texto enviado à IA leva a cidade escolhida, sem Rio Verde", () => {
    const perguntas = [{ texto: "Em qual cidade e bairro é o pedido?", opcoes: [], sobre_local: true }];
    expect(montarRespostas(perguntas, ["Quirinópolis - GO"])).toBe("Em qual cidade e bairro é o pedido? Resposta: Quirinópolis - GO");
    expect(montarRespostas(perguntas, ["Centro, Goiânia - GO"])).toBe("Em qual cidade e bairro é o pedido? Resposta: Centro, Goiânia - GO");
  });
});

describe("soDaCidade (resultado do Google só da cidade pedida)", () => {
  const lugar = (id: string, endereco: string) => ({ id, formattedAddress: endereco });
  const lugares = [
    lugar("q1", "Av. Brasil, 100 - Centro, Quirinópolis - GO, 75860-000, Brasil"),
    lugar("r1", "R. Augusta, 50 - Centro, Rio Verde - GO, 75901-000, Brasil"),
    lugar("q2", "Rua 10, Quirinopolis - GO"),
    lugar("s1", "Santa Helena de Goiás - GO"),
  ];

  it("Quirinópolis fica só com endereços de Quirinópolis", () => {
    expect(soDaCidade(lugares, "Quirinópolis").map((l) => l.id)).toEqual(["q1", "q2"]);
  });

  it("Rio Verde fica só com Rio Verde", () => {
    expect(soDaCidade(lugares, "Rio Verde").map((l) => l.id)).toEqual(["r1"]);
  });

  it("buscarNoGoogle devolve vazio quando o Google só traz outra cidade", async () => {
    const f = vi.fn(async () =>
      new Response(
        JSON.stringify({
          places: [{ id: "r1", formattedAddress: "Rio Verde - GO", internationalPhoneNumber: "+55 64 99999-0001" }],
        }),
      ),
    );
    const r = await buscarNoGoogle({ termo: "loja de tintas", cidade: "Quirinópolis, GO", lat: null, lng: null }, { chave: "k", fetch: f as never });
    expect(r).toEqual([]);
  });
});

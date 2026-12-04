import { describe, expect, it, vi } from "vitest";
import { demandaSchema } from "@/lib/ai/schema";
import { buscarPrestadoresAoPublicar } from "@/lib/convites/automatico";
import { BuscaFalhouError, BuscaNaoConfiguradaError, buscarNoGoogle } from "@/lib/convites/google";
import {
  distanciaKm,
  escolherPrestadores,
  linkConviteWhatsApp,
  mensagemConvite,
  pareceCelular,
  telefoneInternacional,
  type LugarGoogle,
} from "@/lib/convites/ranking";
import { demandaParaLinha } from "@/lib/solicitacoes/mapear";
import { demandaExemplo } from "./fixtures";

const CENTRO = { latitude: -17.7923, longitude: -50.9281 };

function lugar(id: string, extra: Partial<LugarGoogle> = {}): LugarGoogle {
  return {
    id,
    displayName: { text: `Prestador ${id}` },
    internationalPhoneNumber: "+55 64 99999-0001",
    formattedAddress: "R. Exemplo, 1 - Centro, Rio Verde - GO, 75901-000, Brasil",
    location: CENTRO,
    ...extra,
  };
}

describe("telefone", () => {
  it("converte o formato do Google para o do WhatsApp", () => {
    expect(telefoneInternacional("+55 64 99999-0001")).toBe("5564999990001");
    expect(telefoneInternacional("+55 64 3621-0000")).toBe("556436210000");
  });
  it("descarta número estrangeiro ou ausente", () => {
    expect(telefoneInternacional("+1 415 555 0100")).toBeNull();
    expect(telefoneInternacional(undefined)).toBeNull();
  });
  it("reconhece celular", () => {
    expect(pareceCelular("5564999990001")).toBe(true);
    expect(pareceCelular("556436210000")).toBe(false);
  });
});

describe("escolherPrestadores", () => {
  it("põe na frente quem tem boa nota com muitas avaliações", () => {
    const r = escolherPrestadores(
      [
        lugar("poucas", { rating: 5, userRatingCount: 2 }),
        lugar("muitas", { rating: 4.7, userRatingCount: 200 }),
        lugar("sem-nota"),
      ],
      CENTRO,
    );
    expect(r.map((p) => p.place_id)).toEqual(["muitas", "poucas", "sem-nota"]);
  });

  it("deixa de fora quem fechou ou não tem telefone do Brasil", () => {
    const r = escolherPrestadores(
      [
        lugar("fechado", { businessStatus: "CLOSED_PERMANENTLY" }),
        lugar("sem-fone", { internationalPhoneNumber: undefined }),
        lugar("ok", { businessStatus: "OPERATIONAL" }),
      ],
      CENTRO,
    );
    expect(r.map((p) => p.place_id)).toEqual(["ok"]);
  });

  it("fica com no máximo 10 e calcula a distância do centro", () => {
    const muitos = Array.from({ length: 15 }, (_, i) =>
      lugar(`p${i}`, { location: { latitude: CENTRO.latitude + 0.01 * i, longitude: CENTRO.longitude } }),
    );
    const r = escolherPrestadores(muitos, CENTRO);
    expect(r).toHaveLength(10);
    expect(r[0].distancia_km).toBe(0);
    expect(distanciaKm(CENTRO, { latitude: CENTRO.latitude + 0.1, longitude: CENTRO.longitude })).toBeCloseTo(11.1, 0);
  });
});

describe("mensagem do convite", () => {
  it("cita o pedido, traz o link e a opção de sair", () => {
    const texto = mensagemConvite({
      nome: "Refrigeração Frio Bom Ltda ME",
      resumo: "Geladeira parou de gelar",
      cidade: "Rio Verde",
      link: "https://exemplo.com/fornecedor/cadastro",
    });
    expect(texto).toContain("Olá, Refrigeração Frio Bom!");
    expect(texto).toContain('"Geladeira parou de gelar"');
    expect(texto).toContain("https://exemplo.com/fornecedor/cadastro");
    expect(texto).toContain("SAIR");
    expect(linkConviteWhatsApp("5564999990001", "Oi & tchau")).toBe("https://wa.me/5564999990001?text=Oi%20%26%20tchau");
  });
});

describe("buscarNoGoogle", () => {
  const entrada = { termo: "conserto de geladeira", cidade: "Rio Verde, GO", lat: CENTRO.latitude, lng: CENTRO.longitude };

  it("sem chave avisa que não está configurada, sem chamar o Google", async () => {
    const f = vi.fn();
    await expect(buscarNoGoogle(entrada, { chave: "", fetch: f })).rejects.toBeInstanceOf(BuscaNaoConfiguradaError);
    expect(f).not.toHaveBeenCalled();
  });

  it("pede só os campos usados e devolve a lista escolhida", async () => {
    const f = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ places: [lugar("a", { rating: 4.5, userRatingCount: 30 })] }), { status: 200 }),
    );
    const r = await buscarNoGoogle(entrada, { chave: "k", fetch: f });
    expect(r).toEqual([expect.objectContaining({ place_id: "a", telefone: "5564999990001", nota: 4.5 })]);
    const [url, init] = f.mock.calls[0];
    expect(url).toBe("https://places.googleapis.com/v1/places:searchText");
    expect(init.headers["X-Goog-FieldMask"]).toContain("places.internationalPhoneNumber");
    expect(JSON.parse(init.body)).toMatchObject({ textQuery: "conserto de geladeira em Rio Verde, GO", regionCode: "BR" });
  });

  it("chave recusada vira mensagem clara", async () => {
    const f = vi.fn().mockResolvedValue(new Response("negado", { status: 403 }));
    vi.spyOn(console, "error").mockImplementation(() => {});
    await expect(buscarNoGoogle(entrada, { chave: "k", fetch: f })).rejects.toBeInstanceOf(BuscaFalhouError);
  });
});

describe("referência de preço e termo de busca no pedido", () => {
  const base = {
    descricaoOriginal: "geladeira parou",
    organizacaoId: "org",
    usuarioId: "u",
    categorias: [],
    cidades: [],
  };

  it("guarda o termo e a faixa nos detalhes", () => {
    const linha = demandaParaLinha({ ...base, demanda: demandaExemplo() });
    expect(linha.detalhes.termo_busca).toBe("conserto de geladeira");
    expect(linha.detalhes.referencia_preco).toEqual({ minimo: 150, maximo: 400, observacao: expect.any(String) });
  });

  it("descarta faixa sem sentido", () => {
    const linha = demandaParaLinha({
      ...base,
      demanda: demandaExemplo({ referencia_preco: { minimo: 500, maximo: 100, observacao: "x" }, termo_busca: "  " }),
    });
    expect(linha.detalhes.referencia_preco).toBeNull();
    expect(linha.detalhes.termo_busca).toBeNull();
  });

  it("o esquema da IA aceita os campos novos vazios", () => {
    expect(demandaSchema.parse(demandaExemplo({ referencia_preco: null, termo_busca: null })).referencia_preco).toBeNull();
  });
});

describe("busca automática ao publicar", () => {
  const pedido = {
    request_id: "p1",
    resumo: "Geladeira parou",
    categoria: "Refrigeração",
    cidade: "Rio Verde",
    cidade_lat: CENTRO.latitude,
    cidade_lng: CENTRO.longitude,
    termo_sugerido: "conserto de geladeira",
  };

  function supabaseFalso() {
    const rpc = vi.fn(async (nome: string) =>
      nome === "painel_convites" ? { data: [pedido], error: null } : { data: 1, error: null },
    );
    return { rpc };
  }

  it("sem chave do Google não faz nada (nenhum custo)", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "");
    const buscar = vi.fn();
    const r = await buscarPrestadoresAoPublicar("p1", { criarClienteServico: vi.fn(), buscarNoGoogle: buscar });
    expect(r).toEqual({ feito: false, motivo: "sem_chave" });
    expect(buscar).not.toHaveBeenCalled();
    vi.unstubAllEnvs();
  });

  it("com chave, busca pelo termo da IA e grava a lista para a equipe", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "k");
    const supabase = supabaseFalso();
    const achado = { place_id: "a", nome: "Frio", telefone: "5564999990001" };
    const buscar = vi.fn().mockResolvedValue([achado]);
    const r = await buscarPrestadoresAoPublicar("p1", {
      criarClienteServico: () => supabase as never,
      buscarNoGoogle: buscar,
    });
    expect(r).toEqual({ feito: true, encontrados: 1 });
    expect(buscar).toHaveBeenCalledWith(expect.objectContaining({ termo: "conserto de geladeira", cidade: "Rio Verde, GO" }));
    expect(supabase.rpc).toHaveBeenCalledWith("registrar_busca_prestadores", {
      p_request: "p1",
      p_termo: "conserto de geladeira",
      p_itens: [achado],
    });
    vi.unstubAllEnvs();
  });

  it("falha do Google não derruba nada", async () => {
    vi.stubEnv("GOOGLE_PLACES_API_KEY", "k");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const r = await buscarPrestadoresAoPublicar("p1", {
      criarClienteServico: () => supabaseFalso() as never,
      buscarNoGoogle: vi.fn().mockRejectedValue(new Error("caiu")),
    });
    expect(r).toEqual({ feito: false, motivo: "erro" });
    vi.unstubAllEnvs();
  });
});

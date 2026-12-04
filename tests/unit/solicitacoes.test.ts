import { beforeEach, describe, expect, it, vi } from "vitest";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { demandaParaLinha, encontrarCategoria, encontrarCidade } from "@/lib/solicitacoes/mapear";
import { demandaExemplo } from "./fixtures";

const CATEGORIAS = [
  { id: 1, nome: "Elétrica", slug: "eletrica" },
  { id: 3, nome: "Refrigeração e ar-condicionado", slug: "refrigeracao" },
  { id: 4, nome: "Conserto de eletrodomésticos", slug: "eletrodomesticos" },
  { id: 13, nome: "Móveis e equipamentos", slug: "moveis-e-equipamentos" },
  { id: 20, nome: "Desenvolvimento de aplicativos e sistemas", slug: "desenvolvimento-de-aplicativos" },
  { id: 21, nome: "Criação de sites e lojas virtuais", slug: "criacao-de-sites" },
  { id: 22, nome: "Suporte de informática e computadores", slug: "suporte-de-informatica" },
  { id: 23, nome: "Internet, Wi-Fi e cabeamento de rede", slug: "redes-e-internet" },
  { id: 24, nome: "Marketing digital e redes sociais", slug: "marketing-digital" },
  { id: 30, nome: "Pizza e pizzaria", slug: "pizza" },
  { id: 31, nome: "Lanche e hambúrguer", slug: "lanches" },
  { id: 32, nome: "Bolo, doces e salgados", slug: "bolos-e-doces" },
  { id: 33, nome: "Corte de cabelo e barbearia", slug: "cabelo-e-barbearia" },
  { id: 34, nome: "Médico (consulta)", slug: "medico" },
  { id: 35, nome: "Dentista", slug: "dentista" },
  { id: 36, nome: "Entrega rápida (motoboy)", slug: "entregas-rapidas" },
];
const CIDADES = [{ id: 5218805, nome: "Rio Verde" }];

describe("encontrarCategoria", () => {
  it("acha pela palavra principal, ignorando acentos", () => {
    expect(encontrarCategoria({ categoria: "Refrigeracao", subcategoria: "Geladeira" }, CATEGORIAS)).toBe(3);
    expect(encontrarCategoria({ categoria: "Elétrica", subcategoria: null }, CATEGORIAS)).toBe(1);
    expect(encontrarCategoria({ categoria: "Móveis", subcategoria: "Cadeiras" }, CATEGORIAS)).toBe(13);
  });

  it("acha as categorias de tecnologia (TI)", () => {
    expect(encontrarCategoria({ categoria: "Tecnologia", subcategoria: "Desenvolvimento de aplicativo" }, CATEGORIAS)).toBe(20);
    expect(encontrarCategoria({ categoria: "Criação de site", subcategoria: null }, CATEGORIAS)).toBe(21);
    expect(encontrarCategoria({ categoria: "Informática", subcategoria: "Formatação de computador" }, CATEGORIAS)).toBe(22);
    expect(encontrarCategoria({ categoria: "Internet", subcategoria: "Wi-Fi fraco" }, CATEGORIAS)).toBe(23);
    expect(encontrarCategoria({ categoria: "Marketing digital", subcategoria: "Gestão de redes sociais" }, CATEGORIAS)).toBe(24);
  });

  it("acha comida, beleza, saúde e entregas", () => {
    expect(encontrarCategoria({ categoria: "Alimentação", subcategoria: "Pizza" }, CATEGORIAS)).toBe(30);
    expect(encontrarCategoria({ categoria: "Lanches", subcategoria: "Hambúrguer artesanal" }, CATEGORIAS)).toBe(31);
    expect(encontrarCategoria({ categoria: "Confeitaria", subcategoria: "Doce para aniversário" }, CATEGORIAS)).toBe(32);
    expect(encontrarCategoria({ categoria: "Beleza", subcategoria: "Corte de cabelo masculino" }, CATEGORIAS)).toBe(33);
    expect(encontrarCategoria({ categoria: "Saúde", subcategoria: "Médico clínico geral" }, CATEGORIAS)).toBe(34);
    expect(encontrarCategoria({ categoria: "Dentista", subcategoria: null }, CATEGORIAS)).toBe(35);
    expect(encontrarCategoria({ categoria: "Entrega", subcategoria: "Motoboy" }, CATEGORIAS)).toBe(36);
  });

  it("devolve null quando não há correspondência clara", () => {
    expect(encontrarCategoria({ categoria: "Contabilidade", subcategoria: null }, CATEGORIAS)).toBeNull();
  });
});

describe("encontrarCidade", () => {
  it("reconhece a cidade dentro do local informado", () => {
    expect(encontrarCidade("Bairro Popular, Rio Verde - GO", CIDADES)).toBe(5218805);
    expect(encontrarCidade("rio verde", CIDADES)).toBe(5218805);
  });

  it("só casa nomes inteiros e ignora cidades fora da lista", () => {
    expect(encontrarCidade("Rio Verde de Mato Grosso", [{ id: 1, nome: "Verde" }])).toBe(1);
    expect(encontrarCidade("Goiânia", CIDADES)).toBeNull();
    expect(encontrarCidade(null, CIDADES)).toBeNull();
  });
});

describe("demandaParaLinha", () => {
  it("monta a linha da solicitação só com o que foi informado", () => {
    const linha = demandaParaLinha({
      demanda: demandaExemplo({ quantidade: { valor: 2, unidade: "aparelhos" }, orcamento: { minimo: null, maximo: 800 } }),
      descricaoOriginal: "Minha geladeira parou",
      organizacaoId: "org-1",
      usuarioId: "user-1",
      categorias: CATEGORIAS,
      cidades: CIDADES,
      agora: new Date("2026-11-29T12:00:00Z"),
    });
    expect(linha).toMatchObject({
      organization_id: "org-1",
      criado_por: "user-1",
      category_id: 3,
      categoria_sugerida: "Refrigeração · Geladeira",
      city_id: 5218805,
      quantidade: 2,
      quantidade_unidade: "aparelhos",
      orcamento_min: null,
      orcamento_max: 800,
      status: "publicada",
      publicada_em: "2026-11-29T12:00:00.000Z",
    });
    expect(linha.detalhes.origem).toBe("assistente_ia");
  });
});

describe("caminhoSeguro", () => {
  it("aceita caminhos internos", () => {
    expect(caminhoSeguro("/solicitacoes/abc")).toBe("/solicitacoes/abc");
  });
  it("recusa destinos externos", () => {
    expect(caminhoSeguro("https://golpe.com")).toBe("/");
    expect(caminhoSeguro("//golpe.com")).toBe("/");
    expect(caminhoSeguro("/\\golpe.com")).toBe("/");
    expect(caminhoSeguro(null)).toBe("/");
  });
});

// ---------------------------------------------------------------- publicarSolicitacao

type Resposta = { data: unknown; error: unknown };
const respostas: Record<string, Resposta> = {};
const inserido: unknown[] = [];
const atualizado: unknown[] = [];
let claims: { sub?: string } | null = null;
let configurado = true;

function consulta(tabela: string) {
  const q = {
    select: () => q,
    eq: () => q,
    single: async () => respostas[tabela],
    maybeSingle: async () => respostas[tabela],
    update: (linha: unknown) => {
      atualizado.push(linha);
      return q;
    },
    insert: (linha: unknown) => {
      inserido.push(linha);
      return q;
    },
    then: (ok: (r: Resposta) => unknown) => Promise.resolve(respostas[tabela]).then(ok),
  };
  return q;
}

vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () =>
    configurado
      ? { auth: { getClaims: async () => ({ data: claims ? { claims } : null }) }, from: (t: string) => consulta(t) }
      : null,
}));

const tarefasDepois: (() => unknown)[] = [];
vi.mock("next/server", () => ({ after: (f: () => unknown) => tarefasDepois.push(f) }));
const buscaAutomatica = vi.fn();
vi.mock("@/lib/convites/automatico", () => ({ buscarPrestadoresAoPublicar: (id: string) => buscaAutomatica(id) }));

vi.mock("@/lib/supabase/servico", () => ({
  // A cidade já existe e está ativa no banco: garantirCidade não grava nada.
  criarClienteServico: () => ({
    from: () => ({ select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: { id: 1, ativa: true }, error: null }) }) }) }),
  }),
}));
const { publicarSolicitacao } = await import("@/app/solicitacoes/actions");

describe("publicarSolicitacao", () => {
  beforeEach(() => {
    configurado = true;
    claims = { sub: "user-1" };
    inserido.length = 0;
    atualizado.length = 0;
    respostas.profiles = { data: { telefone: "64999990001" }, error: null };
    respostas.organizations = { data: { id: "org-1" }, error: null };
    respostas.categories = { data: CATEGORIAS, error: null };
    respostas.cities = { data: CIDADES, error: null };
    respostas.requests = { data: { id: "req-1" }, error: null };
    vi.spyOn(console, "error").mockImplementation(() => {});
  });

  const entrada = { demanda: demandaExemplo(), descricaoOriginal: "Minha geladeira parou" };

  it("grava na organização pessoal e devolve o id", async () => {
    expect(await publicarSolicitacao(entrada)).toEqual({ ok: true, id: "req-1" });
    expect(inserido[0]).toMatchObject({ organization_id: "org-1", criado_por: "user-1", status: "publicada" });
  });

  it("depois de responder, já manda a IA procurar prestadores", async () => {
    tarefasDepois.length = 0;
    buscaAutomatica.mockReset();
    await publicarSolicitacao(entrada);
    expect(buscaAutomatica).not.toHaveBeenCalled();
    await tarefasDepois[0]();
    expect(buscaAutomatica).toHaveBeenCalledWith("req-1");
  });

  it("pede login quando não há sessão", async () => {
    claims = null;
    expect(await publicarSolicitacao(entrada)).toMatchObject({ ok: false, motivo: "login" });
    expect(inserido).toHaveLength(0);
  });

  it("avisa quando o Supabase não está configurado", async () => {
    configurado = false;
    expect(await publicarSolicitacao(entrada)).toMatchObject({ ok: false, motivo: "nao_configurado" });
  });

  it("recusa demanda fora do esquema", async () => {
    expect(await publicarSolicitacao({ demanda: { resumo: "x" }, descricaoOriginal: "a" })).toMatchObject({
      ok: false,
      motivo: "invalido",
    });
  });

  it("exige o WhatsApp de quem ainda não informou", async () => {
    respostas.profiles = { data: { telefone: null }, error: null };
    expect(await publicarSolicitacao(entrada)).toMatchObject({ ok: false, motivo: "whatsapp" });
    expect(inserido).toHaveLength(0);
  });

  it("salva o WhatsApp informado no perfil e publica", async () => {
    respostas.profiles = { data: null, error: null };
    expect(await publicarSolicitacao({ ...entrada, whatsapp: "(64) 99999-0002" })).toEqual({ ok: true, id: "req-1" });
    expect(atualizado[0]).toEqual({ telefone: "64999990002" });
  });

  it("liga o pedido ao código IBGE da cidade escrita (qualquer cidade do Brasil)", async () => {
    const r = await publicarSolicitacao({ ...entrada, demanda: demandaExemplo({ localizacao: "Centro, Campinas - SP" }) });
    expect(r).toEqual({ ok: true, id: "req-1" });
    expect(inserido[0]).toMatchObject({ city_id: 3509502 });
  });

  it("pede a cidade quando o local não tem cidade, é ambíguo ou não existe no IBGE", async () => {
    for (const [local, trecho] of [
      [null, "Informe a cidade"],
      ["Centro", "Informe a cidade"],
      ["Bom Jesus", "mais de um estado"],
      ["Cidade Inventada - GO", "IBGE"],
    ] as const) {
      const r = await publicarSolicitacao({ ...entrada, demanda: demandaExemplo({ localizacao: local }) });
      expect(r).toMatchObject({ ok: false, motivo: "cidade" });
      expect(r.ok ? "" : r.mensagem).toContain(trecho);
    }
    expect(inserido).toHaveLength(0);
  });

  it("usa a cidade escolhida na lista e mantém o bairro", async () => {
    const r = await publicarSolicitacao({
      ...entrada,
      demanda: demandaExemplo({ localizacao: "Vila Nova, Bom Jesus" }),
      cidadeIbge: 2201903,
    });
    expect(r).toEqual({ ok: true, id: "req-1" });
    expect(inserido[0]).toMatchObject({ city_id: 2201903 });
    expect((inserido[0] as { detalhes: { localizacao_informada: string } }).detalhes.localizacao_informada).toBe("Vila Nova, Bom Jesus - PI");
  });

  it("recusa WhatsApp inválido sem publicar", async () => {
    expect(await publicarSolicitacao({ ...entrada, whatsapp: "123" })).toMatchObject({ ok: false, motivo: "whatsapp" });
    expect(inserido).toHaveLength(0);
  });

  it("informa erro quando o banco recusa", async () => {
    respostas.requests = { data: null, error: { message: "violates row-level security" } };
    const r = await publicarSolicitacao(entrada);
    expect(r).toMatchObject({ ok: false, motivo: "erro" });
    expect(JSON.stringify(r)).not.toContain("row-level");
  });
});

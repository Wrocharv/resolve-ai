import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const LEITURA = "l".repeat(40);
const ESCRITA = "e".repeat(40);
const ADMIN = "a".repeat(40);

/** Banco falso: cada consulta encadeada termina devolvendo `respostas[tabela]`. */
type Chamada = { alvo: string; metodos: [string, unknown[]][] };
let chamadas: Chamada[] = [];
let respostas: Record<string, { data?: unknown; error?: unknown; count?: number }> = {};

function consulta(alvo: string) {
  const registro: Chamada = { alvo, metodos: [] };
  chamadas.push(registro);
  const resultado = () => Promise.resolve({ data: null, error: null, count: 0, ...respostas[alvo] });
  const proxy: unknown = new Proxy(
    {},
    {
      get(_, prop) {
        if (prop === "then") return (ok: (v: unknown) => unknown, erro: (e: unknown) => unknown) => resultado().then(ok, erro);
        return (...args: unknown[]) => {
          registro.metodos.push([String(prop), args]);
          return proxy;
        };
      },
    },
  );
  return proxy;
}
const bancoFalso = {
  from: (tabela: string) => consulta(tabela),
  rpc: (nome: string, args: unknown) => {
    const c = consulta(`rpc:${nome}`) as { args: unknown };
    chamadas.at(-1)!.metodos.push(["args", [args]]);
    return c;
  },
};

vi.mock("@/lib/supabase/servico", () => ({ criarClienteServico: () => bancoFalso }));

const { nivelDaChave, permite, chaveDoCabecalho } = await import("@/lib/api-externa/acesso");
const { executarFerramenta, ferramentasDoNivel } = await import("@/lib/api-externa/ferramentas");

let ip = 0;
function req(url: string, init: { metodo?: string; chave?: string; corpo?: unknown; cabecalho?: "bearer" | "x-api-key" } = {}) {
  ip += 1;
  const headers: Record<string, string> = { "content-type": "application/json", "x-forwarded-for": `10.1.0.${ip}` };
  if (init.chave) {
    if (init.cabecalho === "x-api-key") headers["x-api-key"] = init.chave;
    else headers.authorization = `Bearer ${init.chave}`;
  }
  return new NextRequest(`http://localhost${url}`, {
    method: init.metodo ?? (init.corpo === undefined ? "GET" : "POST"),
    headers,
    body: init.corpo === undefined ? undefined : JSON.stringify(init.corpo),
  });
}

beforeEach(() => {
  chamadas = [];
  respostas = {};
  vi.stubEnv("API_CHAVE_LEITURA", LEITURA);
  vi.stubEnv("API_CHAVE_ESCRITA", ESCRITA);
  vi.stubEnv("API_CHAVE_ADMIN", ADMIN);
});
afterEach(() => vi.unstubAllEnvs());

describe("níveis de acesso", () => {
  it("reconhece cada chave e ignora as erradas", () => {
    expect(nivelDaChave(LEITURA)).toBe("leitura");
    expect(nivelDaChave(ESCRITA)).toBe("escrita");
    expect(nivelDaChave(` ${ADMIN} `)).toBe("admin");
    expect(nivelDaChave("x".repeat(40))).toBeNull();
    expect(nivelDaChave("")).toBeNull();
    expect(nivelDaChave(undefined)).toBeNull();
  });

  it("ignora chaves curtas demais", () => {
    vi.stubEnv("API_CHAVE_ADMIN", "123");
    expect(nivelDaChave("123")).toBeNull();
  });

  it("cada nível inclui os de baixo", () => {
    expect(permite("admin", "leitura")).toBe(true);
    expect(permite("escrita", "leitura")).toBe(true);
    expect(permite("escrita", "admin")).toBe(false);
    expect(permite("leitura", "escrita")).toBe(false);
  });

  it("lê Bearer e x-api-key", () => {
    expect(chaveDoCabecalho(new Headers({ authorization: "Bearer abc" }))).toBe("abc");
    expect(chaveDoCabecalho(new Headers({ "x-api-key": "xyz" }))).toBe("xyz");
    expect(chaveDoCabecalho(new Headers({ authorization: "Basic abc" }))).toBeNull();
  });

  it("separa as ferramentas por nível", () => {
    const nomes = (n: "leitura" | "escrita" | "admin") => ferramentasDoNivel(n).map((f) => f.nome);
    expect(nomes("leitura")).toContain("listar_pedidos");
    expect(nomes("leitura")).not.toContain("atualizar_atendimento");
    expect(nomes("escrita")).toContain("atualizar_atendimento");
    expect(nomes("escrita")).not.toContain("situacao_fornecedor");
    expect(nomes("admin")).toEqual(expect.arrayContaining(["situacao_fornecedor", "atualizar_taxa", "ver_auditoria"]));
  });
});

describe("executarFerramenta", () => {
  const db = bancoFalso as never;

  it("barra quem não tem o nível", async () => {
    const r = await executarFerramenta(db, "situacao_fornecedor", {}, "escrita");
    expect(r).toMatchObject({ ok: false, status: 403, codigo: "nivel_insuficiente" });
    expect(chamadas).toHaveLength(0);
  });

  it("valida a entrada antes de ir ao banco", async () => {
    const r = await executarFerramenta(
      db,
      "situacao_fornecedor",
      { fornecedor_id: "00000000-0000-4000-8000-000000000001", status: "recusado" },
      "admin",
    );
    expect(r).toMatchObject({ ok: false, status: 400, codigo: "entrada_invalida" });
    expect(chamadas).toHaveLength(0);
  });

  it("leitura não recebe documento nem telefone dos fornecedores", async () => {
    respostas.suppliers = { data: [] };
    await executarFerramenta(db, "listar_fornecedores", {}, "leitura");
    const colunas = String(chamadas[0].metodos.find(([m]) => m === "select")![1][0]);
    expect(colunas).not.toMatch(/documento|telefone|email/);

    chamadas = [];
    await executarFerramenta(db, "listar_fornecedores", {}, "admin");
    expect(String(chamadas[0].metodos.find(([m]) => m === "select")![1][0])).toMatch(/documento, telefone/);
  });

  it("atualiza o atendimento sem apagar o que não foi enviado e registra no histórico", async () => {
    respostas.request_handling = { data: { observacoes: "cliente prefere tarde", entregador_nome: "Zé" } };
    const r = await executarFerramenta(
      db,
      "atualizar_atendimento",
      { pedido_id: "00000000-0000-4000-8000-000000000002", etapa: "negociando" },
      "escrita",
    );
    expect(r.ok).toBe(true);
    const rpc = chamadas.find((c) => c.alvo === "rpc:salvar_atendimento")!;
    expect(rpc.metodos[0][1][0]).toMatchObject({
      p_etapa: "negociando",
      p_observacoes: "cliente prefere tarde",
      p_entregador_nome: "Zé",
    });
    const auditoria = chamadas.find((c) => c.alvo === "audit_logs")!;
    expect(auditoria.metodos[0][1][0]).toMatchObject({ acao: "api:atualizar_atendimento", dados: { nivel: "escrita" } });
  });

  it("traduz o erro de permissão do banco", async () => {
    respostas["rpc:definir_situacao_fornecedor"] = { error: { code: "42501", message: "x" } };
    const r = await executarFerramenta(
      db,
      "situacao_fornecedor",
      { fornecedor_id: "00000000-0000-4000-8000-000000000001", status: "aprovado" },
      "admin",
    );
    expect(r).toMatchObject({ ok: false, codigo: "sem_permissao_banco" });
  });
});

describe("API REST /api/v1", () => {
  it("sem chave responde 401", async () => {
    const { GET } = await import("@/app/api/v1/route");
    const r = await GET(req("/api/v1"));
    expect(r.status).toBe(401);
  });

  it("sem chaves configuradas fica desligada", async () => {
    vi.stubEnv("API_CHAVE_LEITURA", "");
    vi.stubEnv("API_CHAVE_ESCRITA", "");
    vi.stubEnv("API_CHAVE_ADMIN", "");
    const { GET } = await import("@/app/api/v1/route");
    expect((await GET(req("/api/v1", { chave: LEITURA }))).status).toBe(503);
  });

  it("mostra o nível e as ferramentas da chave", async () => {
    const { GET } = await import("@/app/api/v1/route");
    const corpo = await (await GET(req("/api/v1", { chave: ESCRITA, cabecalho: "x-api-key" }))).json();
    expect(corpo.nivel).toBe("escrita");
    expect(corpo.ferramentas.map((f: { nome: string }) => f.nome)).toContain("atualizar_atendimento");
  });

  it("GET com parâmetros convertidos e POST para ações", async () => {
    const mod = await import("@/app/api/v1/[ferramenta]/route");
    respostas.requests = { data: [{ id: "1" }] };
    const ctx = (ferramenta: string) => ({ params: Promise.resolve({ ferramenta }) }) as never;
    const r = await mod.GET(req("/api/v1/listar_pedidos?limite=5&status=publicada", { chave: LEITURA }), ctx("listar_pedidos"));
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ pedidos: [{ id: "1" }] });
    expect(chamadas[0].metodos).toContainEqual(["limit", [5]]);

    const naoPode = await mod.GET(req("/api/v1/atualizar_taxa", { chave: ADMIN }), ctx("atualizar_taxa"));
    expect(naoPode.status).toBe(405);

    const semNivel = await mod.POST(
      req("/api/v1/atualizar_taxa", { chave: LEITURA, corpo: { taxa_id: "x", status: "paga" } }),
      ctx("atualizar_taxa"),
    );
    expect(semNivel.status).toBe(403);
  });
});

describe("conector MCP /api/mcp", () => {
  const rpc = (id: number | undefined, method: string, params?: unknown) => ({
    jsonrpc: "2.0",
    ...(id === undefined ? {} : { id }),
    method,
    ...(params ? { params } : {}),
  });

  it("inicia, lista ferramentas do nível e chama", async () => {
    const { POST } = await import("@/app/api/mcp/route");
    const ini = await (await POST(req("/api/mcp", { chave: LEITURA, corpo: rpc(1, "initialize", { protocolVersion: "2025-06-18" }) }))).json();
    expect(ini.result.protocolVersion).toBe("2025-06-18");
    expect(ini.result.capabilities.tools).toBeDefined();

    const aviso = await POST(req("/api/mcp", { chave: LEITURA, corpo: rpc(undefined, "notifications/initialized") }));
    expect(aviso.status).toBe(202);

    const lista = await (await POST(req("/api/mcp", { chave: LEITURA, corpo: rpc(2, "tools/list") }))).json();
    const nomes = lista.result.tools.map((t: { name: string }) => t.name);
    expect(nomes).toContain("resumo");
    expect(nomes).not.toContain("atualizar_atendimento");
    expect(lista.result.tools[0].inputSchema.type).toBe("object");

    respostas.categories = { data: [{ id: 1, nome: "Gás" }] };
    const chamada = await (
      await POST(req("/api/mcp", { chave: LEITURA, corpo: rpc(3, "tools/call", { name: "listar_categorias", arguments: {} }) }))
    ).json();
    expect(chamada.result.structuredContent).toEqual({ categorias: [{ id: 1, nome: "Gás" }] });

    const proibida = await (
      await POST(req("/api/mcp", { chave: LEITURA, corpo: rpc(4, "tools/call", { name: "atualizar_taxa", arguments: {} }) }))
    ).json();
    expect(proibida.error.code).toBe(-32602);
  });

  it("aceita a chave no endereço", async () => {
    const { POST } = await import("@/app/api/mcp/[chave]/route");
    const ctx = { params: Promise.resolve({ chave: ADMIN }) } as never;
    const lista = await (await POST(req(`/api/mcp/${ADMIN}`, { corpo: rpc(1, "tools/list") }), ctx)).json();
    expect(lista.result.tools.map((t: { name: string }) => t.name)).toContain("ver_auditoria");

    const errada = await POST(req("/api/mcp/errada", { corpo: rpc(1, "tools/list") }), {
      params: Promise.resolve({ chave: "errada" }),
    } as never);
    expect(errada.status).toBe(401);
  });
});

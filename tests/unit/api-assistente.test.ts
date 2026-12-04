import { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { demandaExemplo } from "./fixtures";

const interpretar = vi.fn();
const obterProvedorIA = vi.fn();

vi.mock("@/lib/ai", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/ai")>();
  return { ...original, obterProvedorIA: (...a: unknown[]) => obterProvedorIA(...a) };
});

const { IANaoConfiguradaError, IAIndisponivelError } = await import("@/lib/ai/types");
const { emitirFicha } = await import("@/lib/ai/protecao");

let ip = 0;
function requisicao(corpo: unknown, novoIp = true) {
  if (novoIp) ip += 1;
  return new NextRequest("http://localhost/api/assistente", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${ip}` },
    body: typeof corpo === "string" ? corpo : JSON.stringify({ ficha: emitirFicha(Date.now() - 5_000), ...(corpo as object) }),
  });
}

// Texto diferente a cada teste: pedido igual vem do cache e não chamaria a IA.
let n = 0;
let corpoValido = { mensagens: [{ papel: "usuario", texto: "Preciso de um eletricista hoje" }] };

describe("POST /api/assistente", () => {
  beforeEach(() => {
    interpretar.mockReset();
    obterProvedorIA.mockReset();
    obterProvedorIA.mockReturnValue({ nome: "teste", interpretar });
    n += 1;
    corpoValido = { mensagens: [{ papel: "usuario", texto: `Preciso de um eletricista hoje (${n})` }] };
  });

  async function POST(req: NextRequest) {
    const mod = await import("@/app/api/assistente/route");
    return mod.POST(req);
  }

  it("devolve a demanda interpretada", async () => {
    interpretar.mockResolvedValue({ demanda: demandaExemplo(), provedor: "teste", modelo: "m", uso: {} });
    const resp = await POST(requisicao(corpoValido));
    expect(resp.status).toBe(200);
    expect((await resp.json()).demanda.categoria).toBe("Refrigeração");
    expect(interpretar).toHaveBeenCalledWith({ mensagens: corpoValido.mensagens, imagens: [] });
  });

  it("responde 400 para JSON inválido", async () => {
    const resp = await POST(requisicao("{nao é json"));
    expect(resp.status).toBe(400);
    expect((await resp.json()).erro.codigo).toBe("json_invalido");
  });

  it("responde 400 para entrada fora do esquema", async () => {
    const resp = await POST(requisicao({ mensagens: [] }));
    expect(resp.status).toBe(400);
    expect((await resp.json()).erro.codigo).toBe("entrada_invalida");
    expect(interpretar).not.toHaveBeenCalled();
  });

  it("responde 503 quando a IA não está configurada, sem resposta simulada", async () => {
    obterProvedorIA.mockImplementation(() => {
      throw new IANaoConfiguradaError("anthropic");
    });
    const resp = await POST(requisicao(corpoValido));
    expect(resp.status).toBe(503);
    const corpo = await resp.json();
    expect(corpo.erro.codigo).toBe("ia_nao_configurada");
    expect(corpo.demanda).toBeUndefined();
  });

  it("responde 503 quando o provedor está indisponível", async () => {
    interpretar.mockRejectedValue(new IAIndisponivelError("Limite de uso"));
    const resp = await POST(requisicao(corpoValido));
    expect(resp.status).toBe(503);
  });

  it("não expõe detalhes de erros inesperados", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    interpretar.mockRejectedValue(new Error("segredo interno"));
    const resp = await POST(requisicao(corpoValido));
    expect(resp.status).toBe(500);
    expect(JSON.stringify(await resp.json())).not.toContain("segredo");
  });

  it("limita a 6 mensagens por minuto por IP", async () => {
    interpretar.mockImplementation(async () => ({ demanda: demandaExemplo(), provedor: "t", modelo: "m", uso: {} }));
    const mod = await import("@/app/api/assistente/route");
    ip += 1;
    const status: number[] = [];
    for (let i = 0; i < 7; i++) {
      const corpo = { mensagens: [{ papel: "usuario", texto: `Pedido ${n}-${i}` }] };
      status.push((await mod.POST(requisicao(corpo, false))).status);
    }
    expect(status.slice(0, 6).every((s) => s === 200)).toBe(true);
    expect(status[6]).toBe(429);
  });

  it("pedido repetido vem do cache, sem gastar IA de novo", async () => {
    interpretar.mockResolvedValue({ demanda: demandaExemplo(), provedor: "t", modelo: "m", uso: {} });
    expect((await POST(requisicao(corpoValido))).status).toBe(200);
    expect((await POST(requisicao(corpoValido))).status).toBe(200);
    expect(interpretar).toHaveBeenCalledTimes(1);
  });

  it("barra robô: sem ficha, ficha falsa, rápido demais ou campo isca preenchido", async () => {
    const semFicha = new NextRequest("http://localhost/api/assistente", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.9.0.1" },
      body: JSON.stringify(corpoValido),
    });
    expect((await (await POST(semFicha)).json()).erro.codigo).toBe("ficha");
    expect((await (await POST(requisicao({ ...corpoValido, ficha: "123.abc" }))).json()).erro.codigo).toBe("ficha");
    const rapido = await POST(requisicao({ ...corpoValido, ficha: emitirFicha(Date.now()) }));
    expect(rapido.status).toBe(429);
    expect((await rapido.json()).erro.codigo).toBe("muito_rapido");
    expect((await POST(requisicao({ ...corpoValido, site: "http://spam" }))).status).toBe(400);
    expect(interpretar).not.toHaveBeenCalled();
  });
});

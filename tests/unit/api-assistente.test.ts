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

let ip = 0;
function requisicao(corpo: unknown, novoIp = true) {
  if (novoIp) ip += 1;
  return new NextRequest("http://localhost/api/assistente", {
    method: "POST",
    headers: { "content-type": "application/json", "x-forwarded-for": `10.0.0.${ip}` },
    body: typeof corpo === "string" ? corpo : JSON.stringify(corpo),
  });
}

const corpoValido = { mensagens: [{ papel: "usuario", texto: "Preciso de um eletricista hoje" }] };

describe("POST /api/assistente", () => {
  beforeEach(() => {
    interpretar.mockReset();
    obterProvedorIA.mockReset();
    obterProvedorIA.mockReturnValue({ nome: "teste", interpretar });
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

  it("limita a 10 mensagens por minuto por IP", async () => {
    interpretar.mockResolvedValue({ demanda: demandaExemplo(), provedor: "t", modelo: "m", uso: {} });
    const mod = await import("@/app/api/assistente/route");
    ip += 1;
    const status: number[] = [];
    for (let i = 0; i < 11; i++) status.push((await mod.POST(requisicao(corpoValido, false))).status);
    expect(status.slice(0, 10).every((s) => s === 200)).toBe(true);
    expect(status[10]).toBe(429);
  });
});

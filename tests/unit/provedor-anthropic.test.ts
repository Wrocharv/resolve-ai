import Anthropic from "@anthropic-ai/sdk";
import { describe, expect, it, vi } from "vitest";
import { obterProvedorIA } from "@/lib/ai";
import { MODELO_ANTHROPIC_PADRAO, ProvedorAnthropic } from "@/lib/ai/providers/anthropic";
import { IAIndisponivelError, IANaoConfiguradaError, RespostaIAInvalidaError } from "@/lib/ai/types";
import { demandaExemplo, PNG_1PX } from "./fixtures";

function clienteFalso(resposta: unknown | (() => never)) {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  const parse = vi.fn(async (_params: unknown) => (typeof resposta === "function" ? (resposta as () => never)() : resposta));
  return { cliente: { beta: { messages: { parse } } } as unknown as Anthropic, parse };
}

function respostaOk(parsed = demandaExemplo()) {
  return {
    model: MODELO_ANTHROPIC_PADRAO,
    stop_reason: "end_turn",
    parsed_output: parsed,
    usage: { input_tokens: 120, output_tokens: 80 },
  };
}

const entrada = {
  mensagens: [{ papel: "usuario" as const, texto: "Minha geladeira parou de gelar" }],
  imagens: [],
};

describe("ProvedorAnthropic", () => {
  it("devolve a demanda validada e o uso de tokens", async () => {
    const { cliente, parse } = clienteFalso(respostaOk());
    const r = await new ProvedorAnthropic(cliente).interpretar(entrada);
    expect(r.demanda.categoria).toBe("Refrigeração");
    expect(r.uso).toEqual({ tokensEntrada: 120, tokensSaida: 80 });
    const params = parse.mock.calls[0][0] as Record<string, unknown>;
    expect(params.model).toBe(MODELO_ANTHROPIC_PADRAO);
    expect(params.fallbacks).toBe("default");
    expect(params.system).toContain("Nunca invente marca");
    expect(params.system).toContain("nunca um orçamento");
  });

  it("envia as imagens junto da primeira mensagem do usuário", async () => {
    const { cliente, parse } = clienteFalso(respostaOk());
    await new ProvedorAnthropic(cliente).interpretar({
      mensagens: [
        { papel: "usuario", texto: "Veja a foto" },
        { papel: "assistente", texto: "Qual a marca?" },
        { papel: "usuario", texto: "Brastemp" },
      ],
      imagens: [{ tipo: "image/png", dados: PNG_1PX }],
    });
    const { messages } = parse.mock.calls[0][0] as unknown as { messages: { role: string; content: unknown }[] };
    expect(messages.map((m) => m.role)).toEqual(["user", "assistant", "user"]);
    expect(messages[0].content).toEqual([
      { type: "image", source: { type: "base64", media_type: "image/png", data: PNG_1PX } },
      { type: "text", text: "Veja a foto" },
    ]);
    expect(messages[2].content).toBe("Brastemp");
  });

  it("trata recusa como resposta inválida", async () => {
    const { cliente } = clienteFalso({ ...respostaOk(), stop_reason: "refusal", parsed_output: null });
    await expect(new ProvedorAnthropic(cliente).interpretar(entrada)).rejects.toBeInstanceOf(RespostaIAInvalidaError);
  });

  it("trata resposta cortada como inválida", async () => {
    const { cliente } = clienteFalso({ ...respostaOk(), stop_reason: "max_tokens" });
    await expect(new ProvedorAnthropic(cliente).interpretar(entrada)).rejects.toBeInstanceOf(RespostaIAInvalidaError);
  });

  it("não aceita saída fora do esquema", async () => {
    const { cliente } = clienteFalso(respostaOk({ ...demandaExemplo(), tipo: "invalido" as never }));
    await expect(new ProvedorAnthropic(cliente).interpretar(entrada)).rejects.toThrow();
  });

  it("converte limite de uso em indisponibilidade temporária", async () => {
    const { cliente } = clienteFalso(() => {
      throw new Anthropic.RateLimitError(429, undefined, "rate limited", new Headers());
    });
    await expect(new ProvedorAnthropic(cliente).interpretar(entrada)).rejects.toBeInstanceOf(IAIndisponivelError);
  });
});

describe("obterProvedorIA", () => {
  it("exige a chave da Anthropic", () => {
    expect(() => obterProvedorIA({ AI_PROVIDER: "anthropic" } as unknown as NodeJS.ProcessEnv)).toThrow(IANaoConfiguradaError);
  });

  it("recusa provedor desconhecido", () => {
    expect(() => obterProvedorIA({ AI_PROVIDER: "outro", ANTHROPIC_API_KEY: "x" } as unknown as NodeJS.ProcessEnv)).toThrow(
      IANaoConfiguradaError,
    );
  });

  it("cria o provedor Anthropic quando há chave", () => {
    const p = obterProvedorIA({ ANTHROPIC_API_KEY: "sk-teste" } as unknown as NodeJS.ProcessEnv);
    expect(p.nome).toBe("anthropic");
  });

  it("aceita a chave pelo nome alternativo CHAVE_IA", () => {
    const p = obterProvedorIA({ CHAVE_IA: "sk-teste" } as unknown as NodeJS.ProcessEnv);
    expect(p.nome).toBe("anthropic");
  });
});

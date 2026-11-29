import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import { PROMPT_SISTEMA } from "../prompt";
import { demandaSchema } from "../schema";
import {
  IAIndisponivelError,
  RespostaIAInvalidaError,
  type ProvedorIA,
  type ResultadoInterpretacao,
} from "../types";

export const MODELO_ANTHROPIC_PADRAO = "claude-opus-5-5";

type ClienteAnthropic = Pick<Anthropic, "beta">;

export class ProvedorAnthropic implements ProvedorIA {
  readonly nome = "anthropic";

  constructor(
    private readonly cliente: ClienteAnthropic,
    private readonly modelo: string = MODELO_ANTHROPIC_PADRAO,
  ) {}

  async interpretar({
    mensagens,
    imagens,
  }: Parameters<ProvedorIA["interpretar"]>[0]): Promise<ResultadoInterpretacao> {
    // As imagens acompanham a primeira mensagem do usuário.
    const primeiraDoUsuario = mensagens.findIndex((m) => m.papel === "usuario");
    const messages: Anthropic.Beta.BetaMessageParam[] = mensagens.map((m, i) => {
      if (m.papel === "assistente") return { role: "assistant", content: m.texto };
      if (i !== primeiraDoUsuario || imagens.length === 0) return { role: "user", content: m.texto };
      return {
        role: "user",
        content: [
          ...imagens.map(
            (img): Anthropic.Beta.BetaImageBlockParam => ({
              type: "image",
              source: { type: "base64", media_type: img.tipo, data: img.dados },
            }),
          ),
          { type: "text", text: m.texto },
        ],
      };
    });

    let resposta;
    try {
      resposta = await this.cliente.beta.messages.parse({
        model: this.modelo,
        max_tokens: 4000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: PROMPT_SISTEMA,
        output_config: { effort: "low", format: betaZodOutputFormat(demandaSchema) },
        messages,
      });
    } catch (erro) {
      if (erro instanceof Anthropic.RateLimitError) {
        throw new IAIndisponivelError("Limite de uso da IA atingido. Tente novamente em instantes.");
      }
      if (erro instanceof Anthropic.APIConnectionError) {
        throw new IAIndisponivelError("Não foi possível falar com o provedor de IA.");
      }
      if (erro instanceof Anthropic.APIError && (erro.status ?? 0) >= 500) {
        throw new IAIndisponivelError("O provedor de IA está instável no momento.");
      }
      throw erro;
    }

    if (resposta.stop_reason === "refusal") {
      throw new RespostaIAInvalidaError("A IA não pôde processar este pedido.");
    }
    if (resposta.stop_reason === "max_tokens" || !resposta.parsed_output) {
      throw new RespostaIAInvalidaError("A resposta da IA veio incompleta.");
    }

    // Validação extra: a saída da IA nunca é gravada sem passar pelo esquema.
    const demanda = demandaSchema.parse(resposta.parsed_output);

    return {
      demanda,
      provedor: this.nome,
      modelo: resposta.model,
      uso: {
        tokensEntrada: resposta.usage.input_tokens,
        tokensSaida: resposta.usage.output_tokens,
      },
    };
  }
}

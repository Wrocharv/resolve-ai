import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import { ProvedorAnthropic } from "./providers/anthropic";
import { IANaoConfiguradaError, type ProvedorIA } from "./types";

export * from "./types";

/**
 * Escolhe o provedor de IA pelas variáveis de ambiente do servidor.
 * As chaves nunca chegam ao navegador.
 *
 *   AI_PROVIDER=anthropic (padrão)
 *   ANTHROPIC_API_KEY=...  (ou CHAVE_IA, para ambientes que reservam o nome ANTHROPIC_API_KEY)
 *   AI_MODEL=...           (opcional)
 */
export function obterProvedorIA(env: NodeJS.ProcessEnv = process.env): ProvedorIA {
  const provedor = (env.AI_PROVIDER ?? "anthropic").toLowerCase();

  switch (provedor) {
    case "anthropic": {
      const chave = env.ANTHROPIC_API_KEY || env.CHAVE_IA;
      if (!chave) throw new IANaoConfiguradaError(provedor);
      const cliente = new Anthropic({ apiKey: chave, timeout: 60_000 });
      return new ProvedorAnthropic(cliente, env.AI_MODEL || undefined);
    }
    // Novos adaptadores (openai, gemini) entram aqui sem mudar quem chama.
    default:
      throw new IANaoConfiguradaError(provedor);
  }
}

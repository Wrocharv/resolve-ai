import type { Demanda, ImagemEntrada, MensagemEntrada } from "./schema";

export interface ResultadoInterpretacao {
  demanda: Demanda;
  provedor: string;
  modelo: string;
  uso: { tokensEntrada: number; tokensSaida: number };
}

/**
 * Contrato que todo provedor de IA implementa. Trocar de provedor
 * (Anthropic, OpenAI, Gemini) é só registrar outro adaptador.
 */
export interface ProvedorIA {
  readonly nome: string;
  interpretar(entrada: {
    mensagens: MensagemEntrada[];
    imagens: ImagemEntrada[];
  }): Promise<ResultadoInterpretacao>;
}

/** IA não configurada (sem chave). Vira HTTP 503, nunca uma resposta simulada. */
export class IANaoConfiguradaError extends Error {
  constructor(provedor: string) {
    super(`Provedor de IA "${provedor}" não está configurado.`);
    this.name = "IANaoConfiguradaError";
  }
}

/** A IA respondeu, mas não foi possível usar a resposta (recusa, formato inválido). */
export class RespostaIAInvalidaError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "RespostaIAInvalidaError";
  }
}

/** Falha temporária do provedor (limite de uso, indisponibilidade). */
export class IAIndisponivelError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "IAIndisponivelError";
  }
}

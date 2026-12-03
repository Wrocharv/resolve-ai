import "server-only";
import { createHash, timingSafeEqual } from "node:crypto";

/**
 * Níveis de acesso da API externa e do conector MCP.
 * Cada nível inclui os anteriores: escrita também lê, administrador faz tudo.
 */
export const NIVEIS = ["leitura", "escrita", "admin"] as const;
export type Nivel = (typeof NIVEIS)[number];

const VARIAVEL: Record<Nivel, string> = {
  leitura: "API_CHAVE_LEITURA",
  escrita: "API_CHAVE_ESCRITA",
  admin: "API_CHAVE_ADMIN",
};

/** Chaves curtas são fáceis de adivinhar; abaixo disso a chave é ignorada. */
export const TAMANHO_MINIMO_CHAVE = 32;

export function permite(nivelDaChave: Nivel, nivelExigido: Nivel) {
  return NIVEIS.indexOf(nivelDaChave) >= NIVEIS.indexOf(nivelExigido);
}

function resumo(texto: string) {
  return createHash("sha256").update(texto, "utf8").digest();
}

/** Lê as chaves válidas das variáveis de ambiente (nunca do código). */
export function chavesConfiguradas(env: NodeJS.ProcessEnv = process.env) {
  const chaves: { nivel: Nivel; resumo: Buffer }[] = [];
  for (const nivel of NIVEIS) {
    const valor = env[VARIAVEL[nivel]]?.trim();
    if (valor && valor.length >= TAMANHO_MINIMO_CHAVE) chaves.push({ nivel, resumo: resumo(valor) });
  }
  return chaves;
}

/**
 * Descobre o nível de uma chave. Compara os resumos em tempo constante para
 * não vazar, pelo tempo de resposta, quanto da chave estava certo.
 * Se a mesma chave estiver em dois níveis, vale o mais alto.
 */
export function nivelDaChave(chave: string | null | undefined, env: NodeJS.ProcessEnv = process.env): Nivel | null {
  const recebida = chave?.trim();
  if (!recebida) return null;
  const alvo = resumo(recebida);
  let encontrado: Nivel | null = null;
  for (const c of chavesConfiguradas(env)) {
    if (timingSafeEqual(alvo, c.resumo)) encontrado = c.nivel;
  }
  return encontrado;
}

/** Aceita "Authorization: Bearer <chave>" ou "x-api-key: <chave>". */
export function chaveDoCabecalho(headers: Headers) {
  const auth = headers.get("authorization");
  if (auth) {
    const [tipo, ...resto] = auth.trim().split(/\s+/);
    if (tipo?.toLowerCase() === "bearer" && resto.length === 1) return resto[0];
  }
  return headers.get("x-api-key");
}

export const NOME_NIVEL: Record<Nivel, string> = {
  leitura: "Leitura",
  escrita: "Escrita",
  admin: "Administrador",
};

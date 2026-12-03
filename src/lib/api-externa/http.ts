import "server-only";
import { NextResponse } from "next/server";
import { criarClienteServico } from "@/lib/supabase/servico";
import { chavesConfiguradas, nivelDaChave, type Nivel } from "./acesso";
import { criarLimitador } from "@/lib/rate-limit";

const limitar = criarLimitador({ limite: 120, janelaMs: 60_000 });
const limitarFalhas = criarLimitador({ limite: 20, janelaMs: 60_000 });

export function erroJson(status: number, codigo: string, mensagem: string, extra?: object, headers?: HeadersInit) {
  return NextResponse.json({ erro: { codigo, mensagem, ...extra } }, { status, headers: { "Cache-Control": "no-store", ...headers } });
}

export function ipDoCliente(headers: Headers) {
  return headers.get("x-forwarded-for")?.split(",")[0]?.trim() || headers.get("x-real-ip") || "local";
}

export type Autorizado = { nivel: Nivel; db: NonNullable<ReturnType<typeof criarClienteServico>> };

/**
 * Valida a chave e devolve o nível e o cliente do banco, ou uma resposta de erro pronta.
 * O cliente usa a chave de serviço do Supabase, que nunca sai do servidor.
 */
export function autorizar(chave: string | null | undefined, headers: Headers): Autorizado | { resposta: NextResponse } {
  const ip = ipDoCliente(headers);
  if (chavesConfiguradas().length === 0) {
    return { resposta: erroJson(503, "api_desligada", "A API ainda não foi ativada: falta criar as chaves de acesso.") };
  }
  const nivel = nivelDaChave(chave);
  if (!nivel) {
    const tentativas = limitarFalhas(ip);
    if (!tentativas.permitido) {
      return {
        resposta: erroJson(429, "muitas_tentativas", "Muitas tentativas com chave errada. Aguarde um minuto.", undefined, {
          "Retry-After": String(tentativas.tenteEmSegundos),
        }),
      };
    }
    return {
      resposta: erroJson(401, "chave_invalida", "Chave de acesso ausente ou inválida.", undefined, {
        "WWW-Authenticate": 'Bearer realm="resolve-aqui"',
      }),
    };
  }
  const uso = limitar(`${nivel}:${ip}`);
  if (!uso.permitido) {
    return {
      resposta: erroJson(429, "muitas_requisicoes", "Muitas requisições em pouco tempo. Aguarde um instante.", undefined, {
        "Retry-After": String(uso.tenteEmSegundos),
      }),
    };
  }
  const db = criarClienteServico();
  if (!db) return { resposta: erroJson(503, "banco_desligado", "O banco de dados não está configurado neste ambiente.") };
  return { nivel, db };
}

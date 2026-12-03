import type { NextRequest } from "next/server";
import { chaveDoCabecalho } from "@/lib/api-externa/acesso";
import { autorizar } from "@/lib/api-externa/http";
import { metodoNaoPermitido, responderMcp } from "@/lib/api-externa/mcp";

/** Conector MCP. A chave vai no cabeçalho "Authorization: Bearer <chave>" (ou "x-api-key"). */
export async function POST(req: NextRequest) {
  const a = autorizar(chaveDoCabecalho(req.headers), req.headers);
  if ("resposta" in a) return a.resposta;
  return responderMcp(req, a.nivel, a.db);
}

export const GET = metodoNaoPermitido;
export const DELETE = metodoNaoPermitido;

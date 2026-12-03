import type { NextRequest } from "next/server";
import { chaveDoCabecalho } from "@/lib/api-externa/acesso";
import { autorizar } from "@/lib/api-externa/http";
import { metodoNaoPermitido, responderMcp } from "@/lib/api-externa/mcp";

/**
 * O mesmo conector, com a chave no próprio endereço (/api/mcp/<chave>).
 * Existe para apps que não deixam configurar cabeçalho, como o "Adicionar
 * conector personalizado" do Claude. Quem tiver o endereço tem o acesso:
 * trate o endereço inteiro como senha.
 */
export async function POST(req: NextRequest, ctx: RouteContext<"/api/mcp/[chave]">) {
  const { chave } = await ctx.params;
  const a = autorizar(chaveDoCabecalho(req.headers) ?? decodeURIComponent(chave), req.headers);
  if ("resposta" in a) return a.resposta;
  return responderMcp(req, a.nivel, a.db);
}

export const GET = metodoNaoPermitido;
export const DELETE = metodoNaoPermitido;

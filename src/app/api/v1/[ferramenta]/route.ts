import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { chaveDoCabecalho } from "@/lib/api-externa/acesso";
import { acharFerramenta, executarFerramenta } from "@/lib/api-externa/ferramentas";
import { autorizar, erroJson } from "@/lib/api-externa/http";

const MAX_CORPO_BYTES = 64 * 1024;

async function executar(req: NextRequest, nome: string, argumentos: unknown) {
  const a = autorizar(chaveDoCabecalho(req.headers), req.headers);
  if ("resposta" in a) return a.resposta;
  const r = await executarFerramenta(a.db, nome, argumentos, a.nivel);
  if (!r.ok) return erroJson(r.status, r.codigo, r.mensagem, r.detalhes ? { detalhes: r.detalhes } : undefined);
  return NextResponse.json(r.dados, { headers: { "Cache-Control": "no-store" } });
}

/** Converte os parâmetros da URL (sempre texto) para o tipo que a ferramenta espera. */
function argumentosDaUrl(nome: string, params: URLSearchParams) {
  const f = acharFerramenta(nome);
  const props = f
    ? ((z.toJSONSchema(f.entrada, { io: "input", unrepresentable: "any" }) as { properties?: Record<string, { type?: string }> })
        .properties ?? {})
    : {};
  const args: Record<string, unknown> = {};
  for (const [chave, valor] of params) {
    const tipo = props[chave]?.type;
    if (tipo === "number" || tipo === "integer") args[chave] = valor.trim() === "" ? valor : Number(valor);
    else if (tipo === "boolean") args[chave] = valor === "true" ? true : valor === "false" ? false : valor;
    else args[chave] = valor;
  }
  return args;
}

export async function GET(req: NextRequest, ctx: RouteContext<"/api/v1/[ferramenta]">) {
  const { ferramenta } = await ctx.params;
  const f = acharFerramenta(ferramenta);
  if (f && !f.somenteLeitura) {
    return erroJson(405, "use_post", "Esta ação muda dados: envie com POST.", undefined, { Allow: "POST" });
  }
  return executar(req, ferramenta, argumentosDaUrl(ferramenta, req.nextUrl.searchParams));
}

export async function POST(req: NextRequest, ctx: RouteContext<"/api/v1/[ferramenta]">) {
  const { ferramenta } = await ctx.params;
  if (Number(req.headers.get("content-length") ?? 0) > MAX_CORPO_BYTES) {
    return erroJson(413, "corpo_grande", "O envio é grande demais.");
  }
  const texto = await req.text();
  let corpo: unknown = {};
  if (texto.trim()) {
    try {
      corpo = JSON.parse(texto);
    } catch {
      return erroJson(400, "json_invalido", "Não foi possível ler o JSON enviado.");
    }
  }
  return executar(req, ferramenta, corpo);
}

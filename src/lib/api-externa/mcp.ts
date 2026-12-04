import "server-only";
import { NextResponse } from "next/server";
import { z } from "zod";
import { NOME_NIVEL, type Nivel } from "./acesso";
import { executarFerramenta, ferramentasDoNivel, type Banco } from "./ferramentas";

/**
 * Servidor MCP sem estado (transporte "Streamable HTTP", respostas em JSON).
 * Cada POST traz uma mensagem JSON-RPC; não há sessão nem fluxo SSE.
 */

export const VERSOES_MCP = ["2025-11-25", "2025-06-18", "2025-03-26", "2024-11-05"] as const;
const MAX_CORPO_BYTES = 256 * 1024;

type Mensagem = { jsonrpc?: unknown; id?: unknown; method?: unknown; params?: unknown };
type Resposta = { jsonrpc: "2.0"; id: unknown; result?: unknown; error?: { code: number; message: string; data?: unknown } };

function ok(id: unknown, result: unknown): Resposta {
  return { jsonrpc: "2.0", id, result };
}
function falha(id: unknown, code: number, message: string, data?: unknown): Resposta {
  return { jsonrpc: "2.0", id, error: { code, message, ...(data === undefined ? {} : { data }) } };
}

export function descreverFerramentas(nivel: Nivel) {
  return ferramentasDoNivel(nivel).map((f) => ({
    name: f.nome,
    title: f.titulo,
    description: f.descricao,
    inputSchema: z.toJSONSchema(f.entrada, { io: "input", unrepresentable: "any" }),
    annotations: {
      title: f.titulo,
      readOnlyHint: f.somenteLeitura,
      destructiveHint: false,
      idempotentHint: f.somenteLeitura,
      openWorldHint: false,
    },
  }));
}

async function tratar(msg: Mensagem, nivel: Nivel, db: Banco): Promise<Resposta | null> {
  const temId = msg && typeof msg === "object" && "id" in msg && msg.id !== undefined;
  const id = temId ? msg.id : null;
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0" || typeof msg.method !== "string") {
    return falha(id, -32600, "Requisição JSON-RPC inválida.");
  }
  // Notificações não têm resposta.
  if (!temId) return null;

  const params = (msg.params && typeof msg.params === "object" ? msg.params : {}) as Record<string, unknown>;

  switch (msg.method) {
    case "initialize": {
      const pedida = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const versao = (VERSOES_MCP as readonly string[]).includes(pedida) ? pedida : VERSOES_MCP[0];
      return ok(id, {
        protocolVersion: versao,
        capabilities: { tools: { listChanged: false } },
        serverInfo: { name: "resolve-aqui", title: "Resolve Aqui", version: "1.0.0" },
        instructions:
          `Ferramentas do Resolve Aqui (marketplace de serviços, Brasil). Nível desta chave: ${NOME_NIVEL[nivel]}. ` +
          "Valores em reais. Antes de mudar dados, confirme com a pessoa.",
      });
    }
    case "ping":
      return ok(id, {});
    case "tools/list":
      return ok(id, { tools: descreverFerramentas(nivel) });
    case "tools/call": {
      const nome = typeof params.name === "string" ? params.name : "";
      const r = await executarFerramenta(db, nome, params.arguments ?? {}, nivel);
      if (!r.ok && (r.codigo === "ferramenta_desconhecida" || r.codigo === "nivel_insuficiente")) {
        return falha(id, -32602, r.mensagem);
      }
      if (!r.ok) {
        return ok(id, { content: [{ type: "text", text: r.mensagem }], isError: true });
      }
      const estruturado = r.dados && typeof r.dados === "object" && !Array.isArray(r.dados) ? r.dados : { resultado: r.dados };
      return ok(id, {
        content: [{ type: "text", text: JSON.stringify(r.dados, null, 2) }],
        structuredContent: estruturado,
      });
    }
    default:
      return falha(id, -32601, `Método não suportado: ${msg.method}`);
  }
}

/** Atende um POST do MCP já autorizado. */
export async function responderMcp(req: Request, nivel: Nivel, db: Banco) {
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > MAX_CORPO_BYTES) {
    return NextResponse.json(falha(null, -32600, "Mensagem grande demais."), { status: 413 });
  }
  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return NextResponse.json(falha(null, -32700, "JSON inválido."), { status: 400 });
  }

  const lote = Array.isArray(corpo);
  const mensagens = (lote ? corpo : [corpo]) as Mensagem[];
  if (mensagens.length === 0 || mensagens.length > 20) {
    return NextResponse.json(falha(null, -32600, "Envie de 1 a 20 mensagens."), { status: 400 });
  }
  const respostas = (await Promise.all(mensagens.map((m) => tratar(m, nivel, db)))).filter(
    (r): r is Resposta => r !== null,
  );
  if (respostas.length === 0) return new NextResponse(null, { status: 202 });
  return NextResponse.json(lote ? respostas : respostas[0], { headers: { "Cache-Control": "no-store" } });
}

export function metodoNaoPermitido() {
  return new NextResponse(null, { status: 405, headers: { Allow: "POST" } });
}

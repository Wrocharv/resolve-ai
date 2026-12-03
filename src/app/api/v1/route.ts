import { NextResponse, type NextRequest } from "next/server";
import { chaveDoCabecalho, NOME_NIVEL } from "@/lib/api-externa/acesso";
import { autorizar } from "@/lib/api-externa/http";
import { descreverFerramentas } from "@/lib/api-externa/mcp";

/** Mostra o nível da chave e as ações que ela pode usar. */
export async function GET(req: NextRequest) {
  const a = autorizar(chaveDoCabecalho(req.headers), req.headers);
  if ("resposta" in a) return a.resposta;
  return NextResponse.json(
    {
      nivel: a.nivel,
      nivel_nome: NOME_NIVEL[a.nivel],
      ferramentas: descreverFerramentas(a.nivel).map((f) => ({
        nome: f.name,
        titulo: f.title,
        descricao: f.description,
        somente_leitura: f.annotations.readOnlyHint,
        metodo: f.annotations.readOnlyHint ? "GET ou POST" : "POST",
        endereco: `/api/v1/${f.name}`,
        entrada: f.inputSchema,
      })),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

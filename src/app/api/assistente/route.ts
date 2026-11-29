import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  IAIndisponivelError,
  IANaoConfiguradaError,
  RespostaIAInvalidaError,
  obterProvedorIA,
} from "@/lib/ai";
import { pedidoAssistenteSchema } from "@/lib/ai/schema";
import { criarLimitador } from "@/lib/rate-limit";

const limitar = criarLimitador({ limite: 10, janelaMs: 60_000 });
const MAX_CORPO_BYTES = 20 * 1024 * 1024;

function erro(status: number, codigo: string, mensagem: string, headers?: HeadersInit) {
  return NextResponse.json({ erro: { codigo, mensagem } }, { status, headers });
}

function ipDoCliente(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

export async function POST(req: NextRequest) {
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > MAX_CORPO_BYTES) {
    return erro(413, "corpo_grande", "O envio é grande demais. Use no máximo 3 imagens de 5 MB.");
  }

  const limite = limitar(ipDoCliente(req));
  if (!limite.permitido) {
    return erro(429, "muitas_requisicoes", "Muitas mensagens em pouco tempo. Aguarde um instante.", {
      "Retry-After": String(limite.tenteEmSegundos),
    });
  }

  let corpo: unknown;
  try {
    corpo = await req.json();
  } catch {
    return erro(400, "json_invalido", "Não foi possível ler a mensagem enviada.");
  }

  const pedido = pedidoAssistenteSchema.safeParse(corpo);
  if (!pedido.success) {
    return NextResponse.json(
      {
        erro: {
          codigo: "entrada_invalida",
          mensagem: "Confira a mensagem e as imagens enviadas.",
          detalhes: z.flattenError(pedido.error).fieldErrors,
        },
      },
      { status: 400 },
    );
  }

  try {
    const provedor = obterProvedorIA();
    const resultado = await provedor.interpretar(pedido.data);
    return NextResponse.json({ demanda: resultado.demanda });
  } catch (e) {
    if (e instanceof IANaoConfiguradaError) {
      return erro(503, "ia_nao_configurada", "O assistente de IA ainda não está configurado neste ambiente.");
    }
    if (e instanceof IAIndisponivelError) {
      return erro(503, "ia_indisponivel", e.message);
    }
    if (e instanceof RespostaIAInvalidaError) {
      return erro(502, "resposta_invalida", e.message);
    }
    console.error("[assistente] erro inesperado", e);
    return erro(500, "erro_interno", "Algo deu errado do nosso lado. Tente novamente.");
  }
}

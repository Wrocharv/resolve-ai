import { after, NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  IAIndisponivelError,
  IANaoConfiguradaError,
  RespostaIAInvalidaError,
  obterProvedorIA,
} from "@/lib/ai";
import { pedidoAssistenteSchema } from "@/lib/ai/schema";
import {
  chaveCache,
  conferirFicha,
  gravarCache,
  lerCache,
  podeUsarIA,
  registrarUso,
  type Quem,
} from "@/lib/ai/protecao";
import { criarLimitador } from "@/lib/rate-limit";
import { criarClienteServidor } from "@/lib/supabase/server";

// Primeira barreira, por servidor: rajada de mensagens do mesmo IP.
const limitar = criarLimitador({ limite: 6, janelaMs: 60_000 });
const MAX_CORPO_BYTES = 20 * 1024 * 1024;

function erro(status: number, codigo: string, mensagem: string, headers?: HeadersInit) {
  return NextResponse.json({ erro: { codigo, mensagem } }, { status, headers });
}

function ipDoCliente(req: NextRequest) {
  return req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "local";
}

/** Grava o uso depois de responder, sem atrasar o cliente (fora de uma requisição, roda na hora). */
function depois(tarefa: () => Promise<unknown>) {
  try {
    after(tarefa);
  } catch {
    void tarefa();
  }
}

async function usuarioLogado() {
  try {
    const supabase = await criarClienteServidor();
    const { data } = (await supabase?.auth.getClaims()) ?? { data: null };
    return (data?.claims?.sub as string | undefined) ?? null;
  } catch {
    return null;
  }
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

  // Anti-robô: campo isca (pessoa não vê, robô preenche) e ficha com tempo mínimo desde que a tela abriu.
  const extra = (corpo && typeof corpo === "object" ? corpo : {}) as { site?: unknown; ficha?: unknown };
  if (typeof extra.site === "string" && extra.site.trim()) {
    return erro(400, "entrada_invalida", "Confira a mensagem e as imagens enviadas.");
  }
  const ficha = conferirFicha(extra.ficha);
  if (!ficha.ok) {
    return ficha.motivo === "cedo"
      ? erro(429, "muito_rapido", "Aguarde um instante e envie de novo.", { "Retry-After": "2" })
      : erro(400, "ficha", "A página ficou aberta muito tempo. Atualize a página e tente de novo.");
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

  // Mesmo pedido de novo (ex.: clique duplo, robô repetindo): devolve a resposta guardada, sem gastar IA.
  const chave = chaveCache(pedido.data);
  const guardada = lerCache(chave);
  if (guardada) return NextResponse.json({ demanda: guardada });

  const quem: Quem = { usuarioId: await usuarioLogado(), ip: ipDoCliente(req) };
  const decisao = await podeUsarIA(quem);
  if (!decisao.ok) {
    return erro(429, decisao.motivo === "limite_ip" ? "login_necessario" : decisao.motivo, decisao.mensagem);
  }

  try {
    const provedor = obterProvedorIA();
    const resultado = await provedor.interpretar(pedido.data);
    gravarCache(chave, resultado.demanda);
    depois(() =>
      registrarUso(quem, {
        provedor: resultado.provedor,
        modelo: resultado.modelo,
        tokensEntrada: resultado.uso?.tokensEntrada ?? 0,
        tokensSaida: resultado.uso?.tokensSaida ?? 0,
      }),
    );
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

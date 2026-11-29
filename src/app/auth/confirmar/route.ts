import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { VERSAO_TERMOS } from "@/lib/legal";
import { criarClienteServidor } from "@/lib/supabase/server";

/** Recebe o retorno do link mágico ou do Google e cria a sessão. */
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const destino = caminhoSeguro(url.searchParams.get("destino"));
  const falha = new URL("/entrar?erro=link", url.origin);

  const supabase = await criarClienteServidor();
  if (!supabase) return NextResponse.redirect(falha);

  const codigo = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const tipo = url.searchParams.get("type") as EmailOtpType | null;

  let erro: unknown = null;
  if (codigo) {
    ({ error: erro } = await supabase.auth.exchangeCodeForSession(codigo));
  } else if (tokenHash && tipo) {
    ({ error: erro } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: tipo }));
  } else {
    return NextResponse.redirect(falha);
  }

  if (erro) return NextResponse.redirect(falha);

  // Registra o aceite dos termos (dado no formulário de entrada), uma vez por versão.
  const { data } = await supabase.auth.getClaims();
  const usuarioId = data?.claims?.sub;
  if (usuarioId) {
    const { data: existentes } = await supabase
      .from("consents")
      .select("tipo")
      .eq("user_id", usuarioId)
      .eq("versao", VERSAO_TERMOS);
    const faltando = (["termos", "privacidade"] as const).filter(
      (tipo) => !existentes?.some((c) => c.tipo === tipo),
    );
    if (faltando.length) {
      await supabase
        .from("consents")
        .insert(faltando.map((tipo) => ({ user_id: usuarioId, tipo, versao: VERSAO_TERMOS, concedido: true })));
    }
  }

  return NextResponse.redirect(new URL(destino, url.origin));
}

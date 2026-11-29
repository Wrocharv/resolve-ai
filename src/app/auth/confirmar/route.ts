import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { registrarAceiteDosTermos } from "@/lib/supabase/consentimento";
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

  await registrarAceiteDosTermos(supabase);

  return NextResponse.redirect(new URL(destino, url.origin));
}

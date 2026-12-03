import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { configSupabase } from "@/lib/supabase/config";

/**
 * Renova a sessão do Supabase a cada requisição (tokens curtos, cookies
 * atualizados). Não decide permissões: quem decide é a RLS no banco e as
 * verificações nas páginas.
 */
export async function proxy(request: NextRequest) {
  const config = configSupabase();
  if (!config) return NextResponse.next({ request });

  let resposta = NextResponse.next({ request });

  const supabase = createServerClient(config.url, config.chave, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesParaGravar, headers) {
        for (const { name, value } of cookiesParaGravar) request.cookies.set(name, value);
        resposta = NextResponse.next({ request });
        for (const { name, value, options } of cookiesParaGravar) resposta.cookies.set(name, value, options);
        for (const [chave, valor] of Object.entries(headers ?? {})) resposta.headers.set(chave, valor);
      },
    },
  });

  await supabase.auth.getClaims();
  return resposta;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|icons/|icon.png|apple-icon.png|manifest.webmanifest|api/assistente|api/v1|api/mcp).*)"],
};

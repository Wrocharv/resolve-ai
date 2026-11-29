import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { configSupabase } from "./config";

/**
 * Cliente Supabase do servidor, agindo como o usuário logado (sujeito à RLS).
 * Retorna null quando o Supabase ainda não foi configurado.
 */
export async function criarClienteServidor() {
  const config = configSupabase();
  if (!config) return null;
  const loja = await cookies();

  return createServerClient(config.url, config.chave, {
    cookies: {
      getAll() {
        return loja.getAll();
      },
      setAll(cookiesParaGravar) {
        try {
          for (const { name, value, options } of cookiesParaGravar) loja.set(name, value, options);
        } catch {
          // Chamado de um Server Component: não dá para gravar cookies aqui.
          // O proxy renova a sessão a cada requisição, então pode ser ignorado.
        }
      },
    },
  });
}

/** Usuário logado, com o token verificado. null se não houver sessão. */
export async function usuarioAtual() {
  const supabase = await criarClienteServidor();
  if (!supabase) return null;
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  return { id: data.claims.sub as string, email: (data.claims.email as string | undefined) ?? null };
}

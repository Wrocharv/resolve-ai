/**
 * Configuração pública do Supabase. A URL e a chave anon/publishable são
 * públicas por desenho: a segurança vem das regras RLS no banco.
 * Sem elas, o app funciona e avisa que o login ainda não está configurado.
 */
export function configSupabase() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const chave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !chave) return null;
  return { url, chave };
}

export const loginGoogleAtivo = process.env.NEXT_PUBLIC_AUTH_GOOGLE === "true";

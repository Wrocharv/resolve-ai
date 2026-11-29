import "server-only";
import { VERSAO_TERMOS } from "@/lib/legal";
import type { criarClienteServidor } from "./server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

/** Registra o aceite dos termos (dado no formulário de entrada), uma vez por versão. */
export async function registrarAceiteDosTermos(supabase: Cliente) {
  const { data } = await supabase.auth.getClaims();
  const usuarioId = data?.claims?.sub;
  if (!usuarioId) return;
  const { data: existentes } = await supabase
    .from("consents")
    .select("tipo")
    .eq("user_id", usuarioId)
    .eq("versao", VERSAO_TERMOS);
  const faltando = (["termos", "privacidade"] as const).filter((tipo) => !existentes?.some((c) => c.tipo === tipo));
  if (faltando.length) {
    await supabase
      .from("consents")
      .insert(faltando.map((tipo) => ({ user_id: usuarioId, tipo, versao: VERSAO_TERMOS, concedido: true })));
  }
}

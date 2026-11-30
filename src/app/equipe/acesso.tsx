import "server-only";
import Link from "next/link";
import { redirect } from "next/navigation";
import { papelNaEquipe, type PapelEquipe } from "@/lib/equipe/dados";
import { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

/**
 * Confere se quem abriu a página é da equipe. As funções do banco conferem de novo;
 * aqui é só para mostrar a mensagem certa em vez de uma lista vazia.
 */
export async function acessoEquipe(
  destino: string,
): Promise<{ supabase: Cliente; papel: PapelEquipe } | { aviso: React.ReactNode }> {
  const supabase = await criarClienteServidor();
  if (!supabase)
    return { aviso: <p className="text-muted">O painel da equipe ainda não está configurado neste ambiente.</p> };
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) redirect(`/entrar?destino=${destino}`);

  let papel: PapelEquipe | null;
  try {
    papel = await papelNaEquipe(supabase, usuarioId);
  } catch (erro) {
    console.error("[equipe] falha ao conferir acesso", erro);
    return {
      aviso: (
        <p role="alert" className="text-danger">
          Não foi possível conferir seu acesso agora.
        </p>
      ),
    };
  }
  if (!papel) {
    return {
      aviso: (
        <div className="rounded-3xl border border-dashed border-border p-8 text-center">
          <p className="font-semibold">Esta área é só da equipe Resolve Aqui.</p>
          <p className="mt-1 text-sm text-muted">
            Se você deveria ter acesso, peça para um administrador incluir sua conta.
          </p>
        </div>
      ),
    };
  }
  return { supabase, papel };
}

export function Abas({
  base,
  filtros,
  atual,
}: {
  base: string;
  filtros: readonly (readonly [string, string])[];
  atual: string;
}) {
  return (
    <nav aria-label="Filtro" className="-mx-4 flex gap-1 overflow-x-auto px-4 pb-1 sm:mx-0 sm:px-0">
      {filtros.map(([chave, rotulo]) => (
        <Link
          key={chave}
          href={`${base}?situacao=${chave}`}
          aria-current={chave === atual ? "page" : undefined}
          className="shrink-0 rounded-full border border-border px-3 py-1.5 text-sm hover:bg-surface-muted aria-[current=page]:border-primary aria-[current=page]:bg-surface-muted aria-[current=page]:font-semibold"
        >
          {rotulo}
        </Link>
      ))}
    </nav>
  );
}

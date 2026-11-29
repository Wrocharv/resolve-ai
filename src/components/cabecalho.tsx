import Link from "next/link";
import { Suspense } from "react";
import { sair } from "@/app/entrar/actions";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { configSupabase } from "@/lib/supabase/config";
import { papelNaEquipe } from "@/lib/equipe/dados";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/server";

async function MenuConta() {
  const usuario = await usuarioAtual();
  const fornecedor = (escondeNoCelular = false) => (
    <Link
      href="/fornecedor"
      className={`rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted ${escondeNoCelular ? "max-sm:hidden" : ""}`}
    >
      Fornecedor
    </Link>
  );
  if (!usuario) {
    return (
      <>
        {fornecedor()}
        <Link
          href="/entrar"
          className="rounded-full px-2 py-1.5 text-sm sm:px-3 font-semibold text-primary hover:bg-surface-muted"
        >
          Entrar
        </Link>
      </>
    );
  }
  // Só a equipe vê o atalho do painel; se a consulta falhar, o menu segue sem ele.
  const supabase = await criarClienteServidor();
  const daEquipe = supabase ? await papelNaEquipe(supabase, usuario.id).catch(() => null) : null;
  return (
    <>
      {daEquipe && (
        <Link
          href="/equipe"
          className="rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted"
        >
          Equipe
        </Link>
      )}
      {/* No celular não cabem quatro links; para quem é da equipe, o link do fornecedor aparece só em telas maiores. */}
      {fornecedor(!!daEquipe)}
      <Link
        href="/solicitacoes"
        className="rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted"
      >
        <span className="sm:hidden">Pedidos</span>
        <span className="hidden sm:inline">Solicitações</span>
      </Link>
      <form action={sair}>
        <button
          type="submit"
          className="rounded-full px-2 py-1.5 text-sm sm:px-3 text-muted hover:bg-surface-muted hover:text-foreground"
        >
          Sair
        </button>
      </form>
    </>
  );
}

export function Cabecalho() {
  return (
    <header className="mx-auto flex w-full max-w-3xl items-center justify-between gap-2 px-4 py-4 sm:px-6">
      <Link href="/" aria-label="Resolve Aí, página inicial">
        <Logo textoNoCelular={false} />
      </Link>
      <nav className="flex items-center gap-0.5 sm:gap-1" aria-label="Conta">
        {configSupabase() && (
          <Suspense fallback={null}>
            <MenuConta />
          </Suspense>
        )}
        <ThemeToggle />
      </nav>
    </header>
  );
}

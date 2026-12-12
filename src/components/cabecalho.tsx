import { ArrowRight, Wrench } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { sair } from "@/app/entrar/actions";
import { Logo } from "@/components/logo";
import { ThemeToggle } from "@/components/theme-toggle";
import { configSupabase } from "@/lib/supabase/config";
import { papelNaEquipe } from "@/lib/equipe/dados";
import { criarClienteServidor, usuarioAtual } from "@/lib/supabase/server";

/** Endereço fixo do cadastro de prestador (vai no QR do banner: não mudar). */
export const CADASTRO_PRESTADOR = "/fornecedor/cadastro";

/** Faixa do celular, fixa no topo junto com o cabeçalho; só para quem não entrou na conta. */
async function BarraPrestador() {
  if (await usuarioAtual()) return null;
  return (
    <Link
      href={CADASTRO_PRESTADOR}
      className="flex items-center justify-center gap-2 bg-cta px-4 py-2 text-sm font-bold text-cta-foreground hover:bg-cta-hover sm:hidden"
    >
      <Wrench className="h-4 w-4" aria-hidden="true" />
      Seja parceiro: cadastro grátis
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
}

async function MenuConta() {
  const usuario = await usuarioAtual();
  const fornecedor = (escondeNoCelular = false) => (
    <Link
      href="/fornecedor"
      className={`item-menu rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted ${escondeNoCelular ? "max-sm:hidden" : ""}`}
    >
      Fornecedor
    </Link>
  );
  if (!usuario) {
    return (
      <>
        {/* Botão do prestador: no computador fica aqui no menu; no celular vira a faixa logo abaixo (BarraPrestador). */}
        <Link
          href={CADASTRO_PRESTADOR}
          className="mr-1 hidden items-center gap-1.5 rounded-full bg-cta px-4 py-1.5 text-sm font-bold text-cta-foreground hover:bg-cta-hover sm:inline-flex"
        >
          <Wrench className="h-4 w-4" aria-hidden="true" />
          Seja parceiro: cadastro grátis
        </Link>
        <Link
          href="/entrar"
          className="item-entrar rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-white hover:bg-primary-hover sm:px-4"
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
          className="item-menu rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted"
        >
          Equipe
        </Link>
      )}
      {/* No celular não cabem quatro links; para quem é da equipe, o link do fornecedor aparece só em telas maiores. */}
      {fornecedor(!!daEquipe)}
      <Link
        href="/solicitacoes"
        className="item-menu rounded-full px-2 py-1.5 text-sm sm:px-3 font-medium hover:bg-surface-muted"
      >
        <span className="sm:hidden">Pedidos</span>
        <span className="hidden sm:inline">Solicitações</span>
      </Link>
      <form action={sair}>
        <button
          type="submit"
          className="item-menu rounded-full px-2 py-1.5 text-sm sm:px-3 text-muted hover:bg-surface-muted hover:text-foreground"
        >
          Sair
        </button>
      </form>
    </>
  );
}

/** capa=true: topo azul da página inicial, emendado com a capa. */
export function Cabecalho({ capa = false }: { capa?: boolean }) {
  return (
    <header
      className={
        capa
          ? "topo-capa bg-header-hero text-hero-foreground"
          : "sticky top-0 z-20 border-b border-border bg-surface/85 backdrop-blur"
      }
    >
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-2 px-4 py-3 sm:px-6 sm:py-4">
        <Link href="/" aria-label="Resolve Aqui, página inicial">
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
      </div>
      {configSupabase() && (
        <Suspense fallback={null}>
          <BarraPrestador />
        </Suspense>
      )}
    </header>
  );
}

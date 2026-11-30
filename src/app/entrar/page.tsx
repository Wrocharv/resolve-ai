import type { Metadata } from "next";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { configSupabase, loginGoogleAtivo } from "@/lib/supabase/config";
import { entrarComGoogle } from "./actions";
import { FormularioEmail } from "./formulario";

export const metadata: Metadata = { title: "Entrar" };

const ERROS: Record<string, string> = {
  link: "O link de acesso expirou ou já foi usado. Peça um novo abaixo e, desta vez, digite o código que vem no e-mail.",
  google: "Não foi possível entrar com o Google agora. Use o e-mail.",
};

async function ConteudoEntrar({ searchParams }: { searchParams: PageProps<"/entrar">["searchParams"] }) {
  const params = await searchParams;
  const destino = caminhoSeguro(typeof params.destino === "string" ? params.destino : "/");
  const erro = typeof params.erro === "string" ? ERROS[params.erro] : undefined;

  return (
    <>
      {erro && (
        <p role="alert" className="mb-4 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {erro}
        </p>
      )}

      {loginGoogleAtivo && (
        <>
          <form action={entrarComGoogle}>
            <input type="hidden" name="destino" value={destino} />
            <button
              type="submit"
              className="w-full rounded-full border border-border bg-surface px-4 py-2.5 font-semibold hover:bg-surface-muted"
            >
              Continuar com Google
            </button>
          </form>
          <p className="my-4 text-center text-xs uppercase tracking-wide text-muted">ou</p>
        </>
      )}

      <FormularioEmail destino={destino} />
    </>
  );
}

export default function Entrar(props: PageProps<"/entrar">) {
  const configurado = configSupabase() !== null;
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16 pt-8">
        <h1 className="text-2xl font-extrabold tracking-tight">Entrar no Resolve Aqui</h1>
        <p className="mt-2 text-muted">
          Sem senha: enviamos um código de acesso para o seu e-mail. Se for a primeira vez, sua conta é criada
          automaticamente.
        </p>
        <div className="mt-6 rounded-3xl border border-border bg-surface p-5 shadow-sm">
          {configurado ? (
            <Suspense fallback={<p className="text-sm text-muted">Carregando…</p>}>
              <ConteudoEntrar searchParams={props.searchParams} />
            </Suspense>
          ) : (
            <p role="alert" className="text-sm text-muted">
              O login ainda não está configurado neste ambiente.
            </p>
          )}
        </div>
      </main>
    </>
  );
}

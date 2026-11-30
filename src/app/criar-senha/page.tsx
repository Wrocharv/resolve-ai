import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { usuarioAtual } from "@/lib/supabase/server";
import { FormularioNovaSenha } from "../entrar/formulario";

export const metadata: Metadata = { title: "Criar senha" };

async function Conteudo({ searchParams }: { searchParams: PageProps<"/criar-senha">["searchParams"] }) {
  const params = await searchParams;
  const destino = caminhoSeguro(typeof params.destino === "string" ? params.destino : "/");
  const usuario = await usuarioAtual();
  if (!usuario) redirect(`/entrar?destino=${encodeURIComponent(destino)}`);

  return (
    <>
      <p className="mt-2 text-muted">
        Crie uma senha para entrar direto da próxima vez, só com {usuario.email ?? "seu e-mail"} e a senha, sem
        precisar abrir o e-mail.
      </p>
      <div className="mt-6 rounded-3xl border border-border bg-surface p-5 shadow-sm">
        <FormularioNovaSenha destino={destino} />
      </div>
    </>
  );
}

export default function CriarSenha(props: PageProps<"/criar-senha">) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-md flex-1 px-4 pb-16 pt-8">
        <h1 className="text-2xl font-extrabold tracking-tight">Crie sua senha</h1>
        <Suspense fallback={<p className="mt-2 text-sm text-muted">Carregando…</p>}>
          <Conteudo searchParams={props.searchParams} />
        </Suspense>
      </main>
    </>
  );
}

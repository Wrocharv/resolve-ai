import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { catalogoParaCadastro, fornecedorDaConta } from "@/lib/fornecedores/dados";
import { criarClienteServidor } from "@/lib/supabase/server";
import { FormularioFornecedor } from "./formulario";

export const metadata: Metadata = { title: "Cadastro de fornecedor" };

async function Conteudo() {
  const supabase = await criarClienteServidor();
  if (!supabase) return <p className="text-muted">O cadastro de fornecedores ainda não está configurado neste ambiente.</p>;
  const { data: sessao } = await supabase.auth.getClaims();
  const usuarioId = sessao?.claims?.sub as string | undefined;
  if (!usuarioId) redirect("/entrar?destino=/fornecedor/cadastro");

  let dados: Awaited<ReturnType<typeof catalogoParaCadastro>>;
  let jaCadastrado = false;
  try {
    jaCadastrado = !!(await fornecedorDaConta(supabase, usuarioId));
    dados = await catalogoParaCadastro(supabase);
  } catch (erro) {
    console.error("[fornecedor/cadastro] falha ao carregar", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar o formulário agora. Tente de novo em instantes.
      </p>
    );
  }
  if (jaCadastrado) redirect("/fornecedor");
  return <FormularioFornecedor areas={dados.areas} cidades={dados.cidades} />;
}

export default function CadastroFornecedorPage() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <Link href="/fornecedor" className="text-sm text-primary hover:underline">
          ← Área do fornecedor
        </Link>
        <h1 className="mt-4 text-2xl font-extrabold tracking-tight">Cadastre seu serviço ou empresa</h1>
        <p className="mt-2 text-muted">
          Depois do cadastro, nossa equipe confere seus dados. Quando aprovado, você passa a receber pedidos de clientes da sua
          região nas categorias que escolher.
        </p>
        <div className="mt-6 rounded-3xl border border-border bg-surface p-5 shadow-sm sm:p-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Conteudo />
          </Suspense>
        </div>
      </main>
    </>
  );
}

import Link from "next/link";
import { Assistente } from "@/components/assistente";
import { Cabecalho } from "@/components/cabecalho";

export default function Inicio() {
  return (
    <>
      <Cabecalho />

      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col px-4 pb-16 pt-8 sm:px-6 sm:pt-16">
        <h1 className="text-center text-3xl font-extrabold tracking-tight sm:text-5xl">
          O que você precisa resolver hoje?
        </h1>
        <p className="mx-auto mt-3 max-w-xl text-center text-base text-muted sm:text-lg">
          Escreva, fale ou mande uma foto. A gente entende o pedido e leva até quem resolve.
        </p>

        <div className="mt-8 sm:mt-10">
          <Assistente />
        </div>
      </main>

      <footer className="border-t border-border px-4 py-6 text-center text-sm text-muted">
        <p>Resolve Aí · Você tem um problema. Nós encontramos a solução.</p>
        <p className="mt-1">
          Em emergências, ligue para SAMU 192, Bombeiros 193 ou Polícia 190. A plataforma não substitui
          esses serviços.
        </p>
        <p className="mt-2 space-x-4">
          <Link href="/fornecedor" className="hover:text-foreground hover:underline">
            Sou fornecedor
          </Link>
          <Link href="/termos" className="hover:text-foreground hover:underline">
            Termos de Uso
          </Link>
          <Link href="/privacidade" className="hover:text-foreground hover:underline">
            Privacidade
          </Link>
        </p>
      </footer>
    </>
  );
}

import Link from "next/link";
import { ArrowRight, BadgeCheck, LockKeyhole, MapPin, MessageSquareText } from "lucide-react";
import { Assistente } from "@/components/assistente";
import { AtalhosCategorias } from "@/components/atalhos-categorias";
import { Cabecalho } from "@/components/cabecalho";
import { PalavraGirando } from "@/components/capa-palavra";
import { CapaVitrine } from "@/components/capa-vitrine";

const PASSOS = [
  { titulo: "Conte o problema", texto: "Escreva, fale ou mande uma foto. A IA entende e organiza o seu pedido." },
  { titulo: "Receba propostas", texto: "Profissionais e lojas da sua região mandam preço e prazo." },
  { titulo: "Escolha e resolva", texto: "Compare, escolha a melhor proposta e combine direto com quem vai resolver." },
];

export default function Inicio() {
  return (
    <>
      <Cabecalho capa />

      <main className="flex-1">
        <section className="relative overflow-hidden bg-hero text-hero-foreground">
          <div className="capa-brilho -right-24 -top-32 h-[26rem] w-[26rem] bg-sky-400" aria-hidden="true" />
          <div className="capa-brilho -bottom-36 -left-32 h-80 w-80 bg-lime-400" aria-hidden="true" />

          {/* Marca d'água: o sinal de "resolvido" da logo, grande no fundo */}
          <svg
            viewBox="0 0 64 64"
            className="pointer-events-none absolute -right-16 top-10 h-[22rem] w-[22rem] text-white/[0.06] sm:-right-10 sm:h-[36rem] sm:w-[36rem]"
            aria-hidden="true"
          >
            <path d="M18 34l9 9 19-21" fill="none" stroke="currentColor" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
          </svg>

          <div className="relative mx-auto grid w-full max-w-6xl items-center gap-12 px-4 pb-14 pt-8 sm:px-6 sm:pb-20 sm:pt-14 lg:grid-cols-[1.25fr_1fr]">
            <div>
              <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold">
                <MapPin className="h-4 w-4" aria-hidden="true" />
                Agora em Rio Verde (GO)
              </p>

              <h1 className="mt-5 text-[2.35rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
                <span className="sr-only">Precisa de qualquer coisa? Resolve Aqui.</span>
                <span aria-hidden="true">
                  <span className="block">Precisa de</span>
                  <span className="block whitespace-nowrap">
                    <PalavraGirando />?
                  </span>
                  <span className="mt-2 block">
                    <span className="underline decoration-lime-400 decoration-[0.1em] underline-offset-[0.14em]">Resolve Aqui.</span>
                  </span>
                </span>
              </h1>

              <p className="mt-5 max-w-xl text-lg text-white/90 sm:text-xl">
                Você diz o que precisa. Quem resolve em Rio Verde manda proposta. Você escolhe a melhor.{" "}
                <strong className="font-bold text-white">De conserto a comida, de cabelo a médico.</strong>
              </p>

              <div className="mt-8">
                <Assistente naCapa />
              </div>

              <ul className="mt-8 flex flex-col gap-2.5 text-sm font-semibold text-white/90 sm:flex-row sm:flex-wrap sm:gap-x-7">
                <li className="inline-flex items-center gap-2">
                  <BadgeCheck className="h-5 w-5 text-lime-300" aria-hidden="true" />
                  Profissionais verificados
                </li>
                <li className="inline-flex items-center gap-2">
                  <MessageSquareText className="h-5 w-5 text-lime-300" aria-hidden="true" />
                  Propostas em minutos
                </li>
                <li className="inline-flex items-center gap-2">
                  <LockKeyhole className="h-5 w-5 text-lime-300" aria-hidden="true" />
                  Grátis para quem pede
                </li>
              </ul>
            </div>

            <div className="hidden lg:block">
              <CapaVitrine />
            </div>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16" aria-labelledby="titulo-categorias">
          <h2 id="titulo-categorias" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Do que você precisa?
          </h2>
          <p className="mb-6 mt-1 text-muted">Toque numa opção para começar o pedido.</p>
          <AtalhosCategorias />
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 pb-12 sm:px-6 sm:pb-16" aria-labelledby="titulo-como-funciona">
          <h2 id="titulo-como-funciona" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Como funciona
          </h2>
          <p className="mb-6 mt-1 text-muted">Três passos e pronto.</p>
          <ol className="grid gap-4 sm:grid-cols-3">
            {PASSOS.map((p, i) => (
              <li key={p.titulo} className="rounded-3xl border border-border bg-surface p-6">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-cta font-extrabold text-cta-foreground">
                  {i + 1}
                </span>
                <h3 className="mt-4 text-lg font-bold">{p.titulo}</h3>
                <p className="mt-1 text-muted">{p.texto}</p>
              </li>
            ))}
          </ol>

          <div className="mt-10 flex flex-col items-start justify-between gap-5 rounded-3xl bg-slate-900 p-7 text-white sm:flex-row sm:items-center sm:p-9 dark:bg-surface-muted">
            <div>
              <h2 className="text-2xl font-extrabold tracking-tight">É profissional ou tem uma loja?</h2>
              <p className="mt-1 text-white/80">Receba pedidos de clientes de Rio Verde direto no seu celular.</p>
            </div>
            <Link
              href="/fornecedor"
              className="inline-flex shrink-0 items-center gap-2 rounded-full bg-cta px-5 py-3 font-bold text-cta-foreground hover:bg-cta-hover"
            >
              Quero receber pedidos
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface px-4 py-8 text-center text-sm text-muted">
        <p className="font-semibold text-foreground">Resolve Aqui · Você tem um problema. Nós encontramos a solução.</p>
        <p className="mt-1">
          Em emergências, ligue para SAMU 192, Bombeiros 193 ou Polícia 190. A plataforma não substitui
          esses serviços.
        </p>
        <p className="mt-3 space-x-4">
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

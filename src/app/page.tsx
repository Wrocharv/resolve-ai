import Link from "next/link";
import { ArrowRight, BadgeCheck, LockKeyhole, MapPin, MessageSquareText } from "lucide-react";
import { Assistente } from "@/components/assistente";
import { AtalhosCategorias } from "@/components/atalhos-categorias";
import { Cabecalho } from "@/components/cabecalho";
import { AreasCapa } from "@/components/areas-capa";

const PASSOS = [
  { titulo: "Conte o problema", texto: "Escreva, fale ou mande uma foto. A IA entende e organiza o seu pedido." },
  { titulo: "Receba propostas", texto: "Profissionais e lojas da sua região mandam preço e prazo." },
  { titulo: "Escolha e resolva", texto: "Compare, escolha a melhor proposta e combine direto com quem vai resolver." },
];

export default function Inicio() {
  return (
    <>
      <Cabecalho />

      <main className="flex-1">
        <section className="relative overflow-hidden bg-gradient-to-b from-blue-50 via-surface to-background dark:from-blue-950/40">
          <div className="relative mx-auto w-full max-w-4xl px-4 pb-14 pt-10 text-center sm:px-6 sm:pb-20 sm:pt-16">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Agora em Rio Verde (GO)
            </p>

            <h1 className="mt-5 text-[2.7rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
              Do que você precisa <span className="text-primary">agora?</span>
            </h1>

            <p className="mx-auto mt-5 max-w-2xl text-xl font-bold sm:text-3xl">
              A gente tem a solução. Nós resolvemos pra você{" "}
              <span className="inline-block -rotate-2 rounded-lg bg-cta px-2.5 py-0.5 font-extrabold text-cta-foreground shadow-md">
                AGORA.
              </span>
            </p>

            <div className="mx-auto mt-9 max-w-3xl text-left">
              <Assistente destaque />
            </div>

            <div className="mx-auto mt-10 max-w-3xl">
              <AreasCapa />
            </div>

            <ul className="mt-10 flex flex-col items-center justify-center gap-2.5 text-sm font-semibold text-muted sm:flex-row sm:gap-7">
              <li className="inline-flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 text-accent" aria-hidden="true" />
                Profissionais verificados
              </li>
              <li className="inline-flex items-center gap-2">
                <MessageSquareText className="h-5 w-5 text-accent" aria-hidden="true" />
                Propostas em minutos
              </li>
              <li className="inline-flex items-center gap-2">
                <LockKeyhole className="h-5 w-5 text-accent" aria-hidden="true" />
                Grátis para quem pede
              </li>
            </ul>
          </div>
        </section>

        <section className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16" aria-labelledby="titulo-categorias">
          <h2 id="titulo-categorias" className="text-2xl font-extrabold tracking-tight sm:text-3xl">
            Serviços para a sua casa
          </h2>
          <p className="mb-6 mt-1 text-muted">Os pedidos mais comuns. Toque numa opção para começar.</p>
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

import Link from "next/link";
import { ArrowRight, BadgeCheck, LockKeyhole, MapPin, MessageSquareText, Wrench } from "lucide-react";
import { Assistente } from "@/components/assistente";
import { AtalhosCategorias } from "@/components/atalhos-categorias";
import { CADASTRO_PRESTADOR, Cabecalho } from "@/components/cabecalho";
import { AreasCapa } from "@/components/areas-capa";

const PASSOS = [
  { titulo: "Conte o problema", texto: "Escreva, fale ou mande uma foto. A IA entende e organiza o seu pedido." },
  { titulo: "Receba propostas", texto: "Profissionais e lojas da sua região mandam preço e prazo." },
  { titulo: "Escolha e resolva", texto: "Compare, escolha a melhor proposta e combine direto com quem vai resolver." },
];

// Como o prestador trabalha: segue o fluxo real do sistema (cadastro -> análise da equipe -> proposta ao cliente).
// "Recebe primeiro" é verdade no código: o gatilho distribuir_solicitacao manda o pedido publicado na hora para os
// fornecedores aprovados da categoria e da cidade; os achados no Google Maps só recebem convite manual da equipe.
// Não prometer "sem taxa": existe a taxa de contato quando o cliente aceita a proposta (cadastro é que é grátis).
const PASSOS_PRESTADOR = [
  {
    titulo: "Faça seu cadastro grátis",
    texto: "Conte o que você faz, escolha as categorias e as cidades onde atende. Vale para profissional e para loja.",
  },
  {
    titulo: "A equipe confere",
    texto: "Nossa equipe confere seus dados e avisa por e-mail. Aprovado, você passa a receber pedidos.",
  },
  {
    titulo: "Receba pedidos e mande proposta",
    texto: "Os pedidos da sua região chegam para você. Mande preço e prazo; o cliente compara e escolhe.",
  },
];

export default function Inicio() {
  return (
    <>
      <Cabecalho />

      <main className="flex-1">
        <section className="relative overflow-clip bg-gradient-to-b from-blue-50 via-surface to-background dark:from-blue-950/40">
          <div className="relative mx-auto w-full max-w-4xl px-4 pb-14 pt-10 text-center sm:px-6 sm:pb-20 sm:pt-16">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3.5 py-1.5 text-sm font-semibold text-primary">
              <MapPin className="h-4 w-4" aria-hidden="true" />
              Em todo o Brasil
            </p>

            <h1 className="mt-5 text-[3.4rem] font-extrabold leading-[1] tracking-tight sm:text-8xl">
              Pensou? <span className="text-primary">Precisou?</span>
            </h1>

            <p className="mt-5 text-3xl font-extrabold tracking-tight sm:text-5xl">
              A gente resolve.{" "}
              <span className="inline-block -rotate-2 rounded-xl bg-cta px-3 py-0.5 text-cta-foreground shadow-md">AGORA.</span>
            </p>

            {/* Pedido livre: o que não casa com uma categoria fica com categoria_sugerida e a equipe classifica
                (src/lib/solicitacoes/mapear.ts). Médico e dentista existem no catálogo (área Saúde). */}
            <p className="mx-auto mt-6 max-w-2xl text-lg text-muted sm:text-xl">
              Peça <strong className="text-foreground">qualquer coisa</strong>: um serviço, um produto ou material,
              consulta com médico ou dentista. Não achou na lista? Escreva do seu jeito que a gente procura quem resolve.
            </p>

            <div className="mx-auto mt-7 max-w-3xl text-left">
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
        </section>

        <section
          id="prestador"
          className="scroll-mt-24 bg-slate-900 text-white dark:bg-surface-muted"
          aria-labelledby="titulo-prestador"
        >
          <div className="mx-auto w-full max-w-6xl px-4 py-12 sm:px-6 sm:py-16">
            <p className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3.5 py-1.5 text-sm font-semibold">
              <Wrench className="h-4 w-4 text-cta" aria-hidden="true" />
              Parceiro Resolve Aqui
            </p>
            <h2 id="titulo-prestador" className="mt-4 text-2xl font-extrabold tracking-tight sm:text-3xl">
              É profissional ou tem uma loja? Seja Parceiro Resolve Aqui
            </h2>
            <p className="mt-1 text-white/80">Receba pedidos de clientes da sua cidade direto no seu celular.</p>
            <ul className="mb-6 mt-5 flex flex-col gap-2.5 font-semibold sm:flex-row sm:gap-6">
              <li className="inline-flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 shrink-0 text-cta" aria-hidden="true" />
                Cadastro grátis. Só paga quando fizer negócio.
              </li>
              <li className="inline-flex items-center gap-2">
                <BadgeCheck className="h-5 w-5 shrink-0 text-cta" aria-hidden="true" />
                Parceiro aprovado tem prioridade: recebe o pedido primeiro, na hora
              </li>
            </ul>
            <ol className="grid gap-4 sm:grid-cols-3">
              {PASSOS_PRESTADOR.map((p, i) => (
                <li key={p.titulo} className="rounded-3xl border border-white/10 bg-white/5 p-6">
                  <span className="grid h-10 w-10 place-items-center rounded-xl bg-cta font-extrabold text-cta-foreground">
                    {i + 1}
                  </span>
                  <h3 className="mt-4 text-lg font-bold">{p.titulo}</h3>
                  <p className="mt-1 text-white/80">{p.texto}</p>
                </li>
              ))}
            </ol>
            <Link
              href={CADASTRO_PRESTADOR}
              className="mt-8 inline-flex items-center gap-2 rounded-full bg-cta px-6 py-3 font-bold text-cta-foreground hover:bg-cta-hover"
            >
              Quero ser parceiro: cadastro grátis
              <ArrowRight className="h-5 w-5" aria-hidden="true" />
            </Link>
            <p className="mt-3 text-sm text-white/80">
              Cadastro grátis. Só paga quando fizer negócio: a taxa de contato só é cobrada quando o cliente
              aceita a sua proposta.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-border bg-surface px-4 py-8 text-center text-sm text-muted">
        <p className="font-semibold text-foreground">Resolve Aqui · Você tem um problema. Nós encontramos a solução.</p>
        <p className="mt-1">
          Em emergências, ligue para SAMU 192, Bombeiros 193 ou Polícia 190. A plataforma não substitui
          esses serviços.
        </p>
        <p className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-2">
          <Link href={CADASTRO_PRESTADOR} className="font-semibold text-foreground hover:underline">
            Seja parceiro: cadastro grátis
          </Link>
          <Link href="/fornecedor" className="hover:text-foreground hover:underline">
            Área do fornecedor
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

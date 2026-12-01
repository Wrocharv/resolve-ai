import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  ArrowRight,
  Bike,
  CalendarCheck,
  Scissors,
  Search,
  ShoppingBag,
  Smile,
  Stethoscope,
  Truck,
  UtensilsCrossed,
  Wrench,
} from "lucide-react";
import { Escrevendo } from "@/components/escrevendo";
import { LogoMarca } from "@/components/logo";

// Página temporária só para o dono escolher a nova capa. Sai do site antes de publicar.
export const metadata: Metadata = { title: "Propostas de capa", robots: { index: false } };

const FRASES = [
  "Preciso de um eletricista hoje",
  "Quero uma marmita para o almoço",
  "Quero cortar o cabelo amanhã",
  "Preciso de um dentista urgente",
  "Preciso de um frete para mudança",
];

const AREAS = [
  { nome: "Casa e reparos", Icone: Wrench, cor: "bg-amber-400 text-amber-950" },
  { nome: "Comida", Icone: UtensilsCrossed, cor: "bg-orange-500 text-white" },
  { nome: "Beleza", Icone: Scissors, cor: "bg-pink-500 text-white" },
  { nome: "Saúde", Icone: Stethoscope, cor: "bg-rose-500 text-white" },
  { nome: "Dentista", Icone: Smile, cor: "bg-cyan-400 text-cyan-950" },
  { nome: "Entregas", Icone: Bike, cor: "bg-lime-400 text-lime-950" },
  { nome: "Fretes", Icone: Truck, cor: "bg-violet-500 text-white" },
  { nome: "Agenda", Icone: CalendarCheck, cor: "bg-emerald-500 text-white" },
  { nome: "Compras", Icone: ShoppingBag, cor: "bg-sky-400 text-sky-950" },
];

function Topo({ escuro = false }: { escuro?: boolean }) {
  return (
    <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
      <span className="inline-flex items-center gap-2.5">
        <LogoMarca />
        <span className={`text-xl font-extrabold tracking-tight ${escuro ? "text-white" : "text-slate-900"}`}>
          Resolve <span className={escuro ? "text-lime-400" : "text-blue-700"}>Aqui</span>
        </span>
      </span>
      <span className="flex items-center gap-2 text-sm font-semibold">
        <span className={`max-sm:hidden ${escuro ? "text-white/80" : "text-slate-600"}`}>Sou profissional</span>
        <span className={`rounded-full px-4 py-1.5 ${escuro ? "bg-white text-slate-900" : "bg-blue-700 text-white"}`}>Entrar</span>
      </span>
    </header>
  );
}

/* ---------- 1. Superapp escuro ---------- */
function Superapp() {
  const linha = [...AREAS, ...AREAS];
  return (
    <div className="relative min-h-screen overflow-hidden bg-[#060a18] text-white">
      <div className="pointer-events-none absolute -left-40 -top-40 h-[34rem] w-[34rem] rounded-full bg-blue-600/40 blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-20 h-[30rem] w-[30rem] rounded-full bg-lime-400/25 blur-[120px]" />
      <Topo escuro />
      <main className="relative mx-auto w-full max-w-6xl px-4 pb-16 pt-8 text-center sm:px-6 sm:pt-16">
        <p className="mx-auto inline-flex items-center gap-2 rounded-full border border-lime-400/40 bg-lime-400/10 px-4 py-1.5 text-sm font-bold text-lime-300">
          ⚡ O superapp de Rio Verde
        </p>
        <h1 className="mt-6 text-[3.6rem] font-extrabold leading-[0.95] tracking-tighter sm:text-[8.5rem]">
          Pediu.
          <br />
          <span className="bg-gradient-to-r from-lime-300 via-lime-400 to-emerald-400 bg-clip-text text-transparent">
            Resolveu.
          </span>
        </h1>
        <p className="mx-auto mt-6 max-w-2xl text-lg text-white/75 sm:text-2xl">
          Conserto, comida, beleza, saúde e entregas. <strong className="text-white">Tudo num app só.</strong>
        </p>

        <div className="mx-auto mt-9 flex max-w-2xl items-center gap-2 rounded-2xl border border-white/15 bg-white/10 p-2 text-left backdrop-blur">
          <Search className="ml-3 h-5 w-5 shrink-0 text-white/60" />
          <span className="min-w-0 flex-1 truncate py-3 text-white/60">O que você precisa resolver?</span>
          <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-lime-400 px-4 py-3 font-extrabold text-slate-950 sm:px-6">
            Resolver <ArrowRight className="h-5 w-5" />
          </span>
        </div>
      </main>

      <div className="relative space-y-3 pb-16 [mask-image:linear-gradient(90deg,transparent,black_10%,black_90%,transparent)]">
        {[0, 1].map((r) => (
          <div key={r} className={`flex w-max gap-3 ${r ? "faixa-direita" : "faixa-esquerda"}`}>
            {(r ? [...linha].reverse() : linha).map(({ nome, Icone, cor }, k) => (
              <span key={k} className="inline-flex items-center gap-2.5 rounded-full border border-white/10 bg-white/5 py-2 pl-2 pr-5 text-lg font-bold">
                <span className={`grid h-10 w-10 place-items-center rounded-full ${cor}`}>
                  <Icone className="h-5 w-5" />
                </span>
                {nome}
              </span>
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- 2. Busca no centro ---------- */
function Busca() {
  return (
    <div className="min-h-screen bg-white text-slate-900">
      <Topo />
      <main className="mx-auto w-full max-w-4xl px-4 pb-16 pt-10 text-center sm:px-6 sm:pt-20">
        <h1 className="text-[2.7rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
          Diga o que precisa.
          <br />
          <span className="text-blue-700">A gente resolve.</span>
        </h1>
        <p className="mx-auto mt-4 max-w-xl text-lg text-slate-600 sm:text-xl">
          Quem resolve em Rio Verde manda proposta. Você escolhe a melhor. Grátis.
        </p>

        <div className="mx-auto mt-9 max-w-3xl rounded-[1.75rem] border-2 border-blue-600 bg-white p-2 shadow-2xl shadow-blue-600/20 sm:rounded-full">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="flex min-w-0 flex-1 items-center gap-3 px-4 py-3 text-left">
              <Search className="h-6 w-6 shrink-0 text-blue-700" />
              <Escrevendo frases={FRASES} className="flex min-h-[1.6em] items-center truncate text-lg text-slate-500 sm:text-xl" />
            </div>
            <span className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-7 py-3.5 text-lg font-extrabold text-slate-950">
              Resolver <ArrowRight className="h-5 w-5" />
            </span>
          </div>
        </div>

        <ul className="mx-auto mt-10 grid max-w-3xl grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-9">
          {AREAS.map(({ nome, Icone, cor }, k) => (
            <li key={nome} className={`flex flex-col items-center gap-2 ${k === 8 ? "max-sm:hidden" : ""}`}>
              <span className={`grid h-16 w-16 place-items-center rounded-full shadow-lg ${cor}`}>
                <Icone className="h-7 w-7" />
              </span>
              <span className="text-xs font-bold sm:text-sm">{nome}</span>
            </li>
          ))}
        </ul>

        <p className="mt-10 text-sm font-semibold text-slate-500">
          ✓ Profissionais verificados &nbsp;·&nbsp; ✓ Propostas em minutos &nbsp;·&nbsp; ✓ Grátis para quem pede
        </p>
      </main>
    </div>
  );
}

/* ---------- 3. Pessoas em volta ---------- */
const PESSOAS = [
  { e: "👨‍🔧", t: "Eletricista", pos: "left-[2%] top-[8%]", cor: "bg-amber-300" },
  { e: "🍱", t: "Marmita", pos: "right-[4%] top-[4%]", cor: "bg-orange-300" },
  { e: "💈", t: "Barbeiro", pos: "left-[-4%] top-[44%]", cor: "bg-pink-300" },
  { e: "👩‍⚕️", t: "Médica", pos: "right-[-4%] top-[38%]", cor: "bg-rose-300" },
  { e: "🦷", t: "Dentista", pos: "left-[6%] bottom-[4%]", cor: "bg-cyan-300" },
  { e: "🛵", t: "Entregador", pos: "right-[6%] bottom-[2%]", cor: "bg-lime-300" },
  { e: "🚚", t: "Frete", pos: "left-[38%] top-[-6%]", cor: "bg-violet-300" },
  { e: "💅", t: "Manicure", pos: "left-[38%] bottom-[-8%]", cor: "bg-emerald-300" },
];

function Roda() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[22rem] sm:max-w-[30rem]">
      <div className="absolute inset-[12%] rounded-full border-2 border-dashed border-white/25" />
      <div className="absolute inset-[30%] grid place-items-center rounded-full bg-white text-center text-slate-900 shadow-2xl shadow-blue-950/40">
        <div>
          <div className="text-4xl sm:text-6xl">🙋‍♀️</div>
          <div className="mt-1 text-sm font-extrabold sm:text-lg">Você</div>
        </div>
      </div>
      {PESSOAS.map((p, k) => (
        <div key={p.t} className={`flutua absolute ${p.pos} flex flex-col items-center`} style={{ animationDelay: `${k * 0.4}s` }}>
          <span className={`grid h-14 w-14 place-items-center rounded-full text-3xl shadow-xl ring-4 ring-white sm:h-20 sm:w-20 sm:text-4xl ${p.cor}`}>{p.e}</span>
          <span className="mt-1 rounded-full bg-white px-2.5 py-0.5 text-xs font-bold text-slate-900 shadow sm:text-sm">{p.t}</span>
        </div>
      ))}
    </div>
  );
}

function Pessoas() {
  return (
    <div className="relative min-h-screen overflow-hidden bg-[linear-gradient(135deg,#1e3a8a_0%,#1d4ed8_50%,#0ea5e9_100%)] text-white">
      <Topo escuro />
      <main className="relative mx-auto grid w-full max-w-6xl items-center gap-10 px-4 pb-16 pt-6 sm:px-6 sm:pt-12 lg:grid-cols-2">
        <div>
          <p className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-1.5 text-sm font-semibold">📍 Rio Verde (GO)</p>
          <h1 className="mt-5 text-[2.7rem] font-extrabold leading-[1.02] tracking-tight sm:text-7xl">
            Rio Verde inteira <span className="text-lime-300">trabalhando pra você.</span>
          </h1>
          <p className="mt-5 max-w-xl text-lg text-white/85 sm:text-xl">
            Conte o que precisa e receba propostas de quem resolve: do eletricista ao dentista, da marmita à entrega.
          </p>
          <div className="mt-8 flex flex-col gap-3 sm:flex-row">
            <span className="inline-flex items-center justify-center gap-2 rounded-full bg-lime-400 px-7 py-4 text-lg font-extrabold text-slate-950 shadow-xl shadow-lime-900/30">
              Fazer meu pedido grátis <ArrowRight className="h-5 w-5" />
            </span>
            <span className="inline-flex items-center justify-center rounded-full border-2 border-white/40 px-7 py-4 text-lg font-bold">
              Sou profissional
            </span>
          </div>
        </div>
        <div className="max-lg:order-first max-lg:-mx-2 max-lg:pt-4">
          <Roda />
        </div>
      </main>
    </div>
  );
}

export function generateStaticParams() {
  return [{ n: "1" }, { n: "2" }, { n: "3" }];
}

export default async function PropostaCapa({ params }: { params: Promise<{ n: string }> }) {
  const { n } = await params;
  if (n === "1") return <Superapp />;
  if (n === "2") return <Busca />;
  if (n === "3") return <Pessoas />;
  notFound();
}

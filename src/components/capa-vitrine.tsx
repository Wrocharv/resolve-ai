import { BadgeCheck, Clock, Star } from "lucide-react";
import { LogoMarca } from "@/components/logo";

const PROPOSTAS = [
  { nome: "Carlos Eletricista", nota: "4,9", preco: "R$ 120", prazo: "Hoje, 14h" },
  { nome: "Rede Elétrica RV", nota: "4,8", preco: "R$ 140", prazo: "Hoje, 16h" },
  { nome: "Marcos Instalações", nota: "5,0", preco: "R$ 150", prazo: "Amanhã, 8h" },
];

/** Ilustração da capa (só no computador): um celular recebendo propostas. Não é interativa. */
export function CapaVitrine() {
  return (
    <div className="relative mx-auto w-full max-w-sm" aria-hidden="true">
      <div className="rotate-2 rounded-[2.5rem] border-[10px] border-slate-950/80 bg-slate-50 p-4 text-slate-900 shadow-2xl shadow-blue-950/50">
        <div className="flex items-center gap-2">
          <LogoMarca className="h-7 w-7" />
          <span className="font-extrabold">
            Resolve <span className="text-blue-700">Aqui</span>
          </span>
        </div>

        <div className="mt-4 rounded-2xl bg-blue-700 p-3.5 text-sm text-white">
          <p className="text-xs font-semibold uppercase tracking-wide text-white/70">Seu pedido</p>
          <p className="mt-1 font-semibold">Preciso de um eletricista ainda hoje</p>
        </div>

        <p className="mt-4 flex items-center gap-1.5 text-sm font-bold">
          <span className="h-2 w-2 animate-pulse rounded-full bg-lime-500" />
          3 propostas chegaram
        </p>

        <ul className="mt-2 space-y-2">
          {PROPOSTAS.map((p, i) => (
            <li
              key={p.nome}
              className={`capa-proposta rounded-2xl border bg-white p-3 ${i === 0 ? "border-lime-400 ring-2 ring-lime-300" : "border-slate-200"}`}
              style={{ animationDelay: `${0.4 + i * 0.35}s` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-bold">
                  {p.nome}
                  <BadgeCheck className="h-4 w-4 text-blue-600" />
                </span>
                <span className="text-base font-extrabold text-blue-700">{p.preco}</span>
              </div>
              <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                <span className="inline-flex items-center gap-1">
                  <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                  {p.nota}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Clock className="h-3.5 w-3.5" />
                  {p.prazo}
                </span>
              </div>
            </li>
          ))}
        </ul>

        <div className="mt-3 rounded-full bg-lime-400 py-2.5 text-center text-sm font-extrabold text-slate-900">
          Escolher a melhor
        </div>
      </div>

      <div className="absolute -right-8 -top-6 rotate-6 rounded-2xl bg-white px-4 py-3 text-slate-900 shadow-xl">
        <p className="text-xs text-slate-500">Para quem pede</p>
        <p className="text-lg font-extrabold text-blue-700">100% grátis</p>
      </div>
    </div>
  );
}

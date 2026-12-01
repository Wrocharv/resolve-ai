"use client";

import {
  Bike,
  CalendarCheck,
  ShoppingBag,
  Scissors,
  Smile,
  Stethoscope,
  Truck,
  UtensilsCrossed,
  Wrench,
  type LucideIcon,
} from "lucide-react";
import { EVENTO_SUGESTAO } from "@/components/assistente";

type Area = { nome: string; pedido: string; Icone: LucideIcon; cor: string; soComputador?: boolean };

/** Áreas da capa: mostram de relance que no Resolve Aqui se pede de tudo. */
const AREAS: Area[] = [
  { nome: "Casa e reparos", pedido: "Preciso de um eletricista", Icone: Wrench, cor: "bg-amber-400 text-amber-950" },
  { nome: "Comida", pedido: "Quero pedir uma marmita para o almoço", Icone: UtensilsCrossed, cor: "bg-orange-500 text-white" },
  { nome: "Beleza", pedido: "Quero agendar um corte de cabelo", Icone: Scissors, cor: "bg-pink-500 text-white" },
  { nome: "Saúde", pedido: "Preciso marcar uma consulta médica", Icone: Stethoscope, cor: "bg-rose-500 text-white" },
  { nome: "Dentista", pedido: "Preciso de um dentista", Icone: Smile, cor: "bg-cyan-400 text-cyan-950" },
  { nome: "Entregas", pedido: "Preciso que busquem e entreguem um pacote", Icone: Bike, cor: "bg-lime-400 text-lime-950" },
  { nome: "Fretes", pedido: "Preciso de um frete para uma mudança", Icone: Truck, cor: "bg-violet-500 text-white" },
  { nome: "Agenda", pedido: "Quero agendar um horário", Icone: CalendarCheck, cor: "bg-emerald-500 text-white" },
  { nome: "Compras", pedido: "Preciso comprar 300 cadeiras para minha igreja", Icone: ShoppingBag, cor: "bg-sky-400 text-sky-950", soComputador: true },
];

/** Painel "central" da capa: grade de áreas como num aplicativo. Tocar numa área preenche o pedido. */
export function CapaCentral() {
  return (
    <div className="rounded-3xl bg-white/10 p-3 ring-1 ring-white/20 backdrop-blur-sm sm:p-5">
      <div className="mb-3 flex items-center justify-between px-1 text-sm font-semibold max-lg:hidden">
        <span>Central Resolve Aqui</span>
        <span className="inline-flex items-center gap-1.5 text-white/80">
          <span className="h-2 w-2 animate-pulse rounded-full bg-lime-400" aria-hidden="true" />
          Rio Verde
        </span>
      </div>
      <ul className="grid grid-cols-4 gap-2 lg:grid-cols-3 lg:gap-3" aria-label="Áreas atendidas">
        {AREAS.map(({ nome, pedido, Icone, cor, soComputador }) => (
          <li key={nome} className={soComputador ? "max-lg:hidden" : ""}>
            <button
              type="button"
              onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_SUGESTAO, { detail: pedido }))}
              className="flex h-full w-full flex-col items-center gap-1.5 rounded-2xl p-1.5 text-center transition hover:bg-white/10 lg:gap-2.5 lg:bg-white lg:p-4 lg:text-slate-900 lg:shadow-lg lg:shadow-blue-950/20 lg:hover:-translate-y-0.5 lg:hover:bg-white"
            >
              <span className={`grid h-12 w-12 place-items-center rounded-2xl shadow-md lg:h-14 lg:w-14 ${cor}`}>
                <Icone className="h-6 w-6 lg:h-7 lg:w-7" aria-hidden="true" />
              </span>
              <span className="text-xs font-bold leading-tight lg:text-sm">{nome}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-center text-xs font-semibold text-white/80 lg:text-sm">
        E muito mais: se você precisa, alguém aqui resolve.
      </p>
    </div>
  );
}

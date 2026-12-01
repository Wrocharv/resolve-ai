"use client";

import {
  Bike,
  CalendarCheck,
  Scissors,
  ShoppingBag,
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
  { nome: "Comida", pedido: "Quero uma marmita para o almoço", Icone: UtensilsCrossed, cor: "bg-orange-500 text-white" },
  { nome: "Beleza", pedido: "Quero agendar um corte de cabelo", Icone: Scissors, cor: "bg-pink-500 text-white" },
  { nome: "Saúde", pedido: "Preciso marcar uma consulta médica", Icone: Stethoscope, cor: "bg-rose-500 text-white" },
  { nome: "Dentista", pedido: "Preciso de um dentista", Icone: Smile, cor: "bg-cyan-400 text-cyan-950" },
  { nome: "Entregas", pedido: "Preciso que busquem e entreguem um pacote", Icone: Bike, cor: "bg-lime-400 text-lime-950" },
  { nome: "Fretes", pedido: "Preciso de um frete para uma mudança", Icone: Truck, cor: "bg-violet-500 text-white" },
  { nome: "Agenda", pedido: "Quero agendar um horário", Icone: CalendarCheck, cor: "bg-emerald-500 text-white" },
  { nome: "Compras", pedido: "Preciso comprar 300 cadeiras para minha igreja", Icone: ShoppingBag, cor: "bg-sky-400 text-sky-950", soComputador: true },
];

/** Ícones redondos das áreas, como num aplicativo. Tocar numa área preenche o pedido. */
export function AreasCapa() {
  return (
    <ul className="grid grid-cols-4 gap-x-2 gap-y-5 sm:grid-cols-9" aria-label="Áreas atendidas">
      {AREAS.map(({ nome, pedido, Icone, cor, soComputador }) => (
        <li key={nome} className={soComputador ? "max-sm:hidden" : ""}>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_SUGESTAO, { detail: pedido }))}
            className="group flex w-full flex-col items-center gap-2 text-center"
          >
            <span className={`grid h-16 w-16 place-items-center rounded-full shadow-lg transition group-hover:-translate-y-1 group-hover:shadow-xl ${cor}`}>
              <Icone className="h-7 w-7" aria-hidden="true" />
            </span>
            <span className="text-xs font-bold leading-tight sm:text-sm">{nome}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

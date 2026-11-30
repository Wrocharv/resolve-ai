"use client";

import {
  Laptop,
  Package,
  PaintRoller,
  Refrigerator,
  ShowerHead,
  Snowflake,
  Truck,
  Zap,
  type LucideIcon,
} from "lucide-react";
import { EVENTO_SUGESTAO } from "@/components/assistente";

type Atalho = { titulo: string; detalhe: string; pedido: string; Icone: LucideIcon; cor: string; corIcone: string };

const ATALHOS: Atalho[] = [
  { titulo: "Ar-condicionado", detalhe: "Instalação e limpeza", pedido: "Preciso de manutenção no meu ar-condicionado", Icone: Snowflake, cor: "bg-cat-1", corIcone: "text-blue-600 dark:text-blue-300" },
  { titulo: "Eletricista", detalhe: "Reparos e instalação", pedido: "Preciso de um eletricista", Icone: Zap, cor: "bg-cat-2", corIcone: "text-amber-600 dark:text-amber-300" },
  { titulo: "Encanador", detalhe: "Vazamento e entupimento", pedido: "Preciso de um encanador para um vazamento", Icone: ShowerHead, cor: "bg-cat-3", corIcone: "text-cyan-700 dark:text-cyan-300" },
  { titulo: "Eletrodomésticos", detalhe: "Geladeira, máquina de lavar", pedido: "Minha geladeira parou de funcionar", Icone: Refrigerator, cor: "bg-cat-4", corIcone: "text-pink-600 dark:text-pink-300" },
  { titulo: "Pintura", detalhe: "Casa e comércio", pedido: "Quero pintar a minha casa", Icone: PaintRoller, cor: "bg-cat-4", corIcone: "text-pink-600 dark:text-pink-300" },
  { titulo: "Informática", detalhe: "Computador, rede, câmeras", pedido: "Meu computador está muito lento", Icone: Laptop, cor: "bg-cat-1", corIcone: "text-blue-600 dark:text-blue-300" },
  { titulo: "Fretes", detalhe: "Mudança e entregas", pedido: "Preciso de um frete para uma mudança", Icone: Truck, cor: "bg-cat-2", corIcone: "text-amber-600 dark:text-amber-300" },
  { titulo: "Compras em volume", detalhe: "Cotação com lojas", pedido: "Preciso comprar 300 cadeiras para minha igreja", Icone: Package, cor: "bg-cat-3", corIcone: "text-cyan-700 dark:text-cyan-300" },
];

/** Atalhos da página inicial: ao tocar, o pedido de exemplo vai para o campo do assistente. */
export function AtalhosCategorias() {
  return (
    <ul className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
      {ATALHOS.map(({ titulo, detalhe, pedido, Icone, cor, corIcone }) => (
        <li key={titulo}>
          <button
            type="button"
            onClick={() => window.dispatchEvent(new CustomEvent(EVENTO_SUGESTAO, { detail: pedido }))}
            className="flex h-full w-full flex-col items-start gap-3 rounded-2xl border border-border bg-surface p-4 text-left transition hover:-translate-y-0.5 hover:border-primary/40 hover:shadow-md sm:p-5"
          >
            <span className={`grid h-12 w-12 place-items-center rounded-2xl ${cor}`}>
              <Icone className={`h-6 w-6 ${corIcone}`} aria-hidden="true" />
            </span>
            <span>
              <span className="block font-bold">{titulo}</span>
              <span className="mt-0.5 block text-sm text-muted">{detalhe}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

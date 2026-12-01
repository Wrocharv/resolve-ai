"use client";

import { useEffect, useState } from "react";

/** Exemplos que giram no título da capa, para mostrar que dá para pedir de tudo. */
export const PALAVRAS_CAPA = [
  "um eletricista",
  "uma marmita",
  "um barbeiro",
  "um dentista",
  "um frete",
  "um encanador",
  "um médico",
  "uma entrega",
];

/** Palavra do título que troca sozinha. Quem prefere menos movimento vê só a primeira. */
export function PalavraGirando() {
  const [indice, setIndice] = useState(0);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const id = window.setInterval(() => setIndice((i) => (i + 1) % PALAVRAS_CAPA.length), 2200);
    return () => window.clearInterval(id);
  }, []);

  return (
    <span key={indice} className="capa-palavra inline-block text-lime-300">
      {PALAVRAS_CAPA[indice]}
    </span>
  );
}

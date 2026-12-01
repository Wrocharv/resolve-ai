"use client";

import { useEffect, useState } from "react";

/** Texto que se escreve e se apaga sozinho, frase por frase. */
export function Escrevendo({ frases, className = "" }: { frases: string[]; className?: string }) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [apagando, setApagando] = useState(false);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const id = window.setTimeout(() => setN(frases[0].length), 0);
      return () => window.clearTimeout(id);
    }
    const frase = frases[i];
    let espera = apagando ? 25 : 55;
    if (!apagando && n === frase.length) espera = 1600;
    const id = window.setTimeout(() => {
      if (!apagando && n === frase.length) setApagando(true);
      else if (apagando && n === 0) {
        setApagando(false);
        setI((i + 1) % frases.length);
      } else setN(n + (apagando ? -1 : 1));
    }, espera);
    return () => window.clearTimeout(id);
  }, [i, n, apagando, frases]);

  return (
    <span className={className}>
      {frases[i].slice(0, n)}
      <span className="ml-0.5 inline-block w-[2px] animate-pulse self-stretch bg-current align-middle" style={{ height: "1.1em" }} />
    </span>
  );
}

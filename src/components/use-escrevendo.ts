"use client";

import { useEffect, useState } from "react";

/** Devolve o texto de uma frase sendo escrita e apagada, uma frase por vez (para o campo de pedido). */
export function useEscrevendo(frases: string[], ativo: boolean) {
  const [i, setI] = useState(0);
  const [n, setN] = useState(0);
  const [apagando, setApagando] = useState(false);

  useEffect(() => {
    if (!ativo) return;
    const parado = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const frase = frases[i];
    let espera = apagando ? 25 : 55;
    if (parado) espera = 0;
    else if (!apagando && n === frase.length) espera = 1700;
    const id = window.setTimeout(() => {
      if (parado) setN(frase.length);
      else if (!apagando && n === frase.length) setApagando(true);
      else if (apagando && n === 0) {
        setApagando(false);
        setI((i + 1) % frases.length);
      } else setN(n + (apagando ? -1 : 1));
    }, espera);
    return () => window.clearTimeout(id);
  }, [ativo, i, n, apagando, frases]);

  return frases[i].slice(0, n);
}

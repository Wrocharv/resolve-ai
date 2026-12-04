"use client";

import { useState } from "react";
import { rotuloCidade, type Municipio } from "@/lib/ibge/cidades";
import { CampoCidade, useCidades } from "./campo-cidade";

/** "Centro, Quirinópolis - GO" ou "Quirinópolis - GO". */
export function montarLocal(municipio: Municipio | null, bairro: string) {
  if (!municipio) return "";
  const b = bairro.trim().replace(/,/g, " ");
  return b ? `${b}, ${rotuloCidade(municipio)}` : rotuloCidade(municipio);
}

/**
 * Pergunta de local em dois passos: primeiro a CIDADE (lista oficial do IBGE), depois o bairro.
 * Devolve o local já montado, ou "" enquanto a cidade não for válida.
 */
export function CampoLocal({
  id,
  pergunta,
  localConhecido,
  aoMudar,
}: {
  id: string;
  pergunta: string;
  localConhecido: string | null;
  aoMudar: (local: string, cidadeInvalida: boolean) => void;
}) {
  const { indice } = useCidades();
  // null = o cliente ainda não mexeu: mostra a cidade que ele já tinha dito (se houver).
  const [editada, setEditada] = useState<string | null>(null);
  const [bairro, setBairro] = useState("");

  const conhecida = indice ? indice.doLocal(localConhecido) : null;
  const cidade = editada ?? (conhecida?.tipo === "achou" ? rotuloCidade(conhecida.municipio) : "");
  const lida = indice && cidade.trim() ? indice.lerRotulo(cidade) : null;
  const municipio = lida?.tipo === "achou" ? lida.municipio : null;

  return (
    <fieldset className="mt-2 space-y-3">
      <legend className="sr-only">{pergunta}</legend>
      <CampoCidade
        id={`${id}-cidade`}
        rotulo="1. Cidade"
        valor={cidade}
        aoMudar={(texto, m) => {
          setEditada(texto);
          aoMudar(montarLocal(m, bairro), !!texto.trim() && !m);
        }}
      />
      <div>
        <label htmlFor={`${id}-bairro`} className="block text-sm font-medium">
          2. Bairro <span className="font-normal text-muted">(opcional)</span>
        </label>
        <input
          id={`${id}-bairro`}
          type="text"
          value={bairro}
          disabled={!municipio}
          autoComplete="off"
          maxLength={120}
          placeholder={municipio ? `Bairro em ${municipio.nome}` : "Escolha a cidade primeiro"}
          onChange={(e) => {
            setBairro(e.target.value);
            aoMudar(montarLocal(municipio, e.target.value), false);
          }}
          className="mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 disabled:opacity-60"
        />
      </div>
    </fieldset>
  );
}

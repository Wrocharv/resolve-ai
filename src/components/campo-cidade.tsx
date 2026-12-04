"use client";

import { useEffect, useId, useMemo, useState } from "react";
import {
  IndiceCidades,
  mensagemCidade,
  rotuloCidade,
  type Municipio,
  type MunicipioCompacto,
  type ResultadoCidade,
} from "@/lib/ibge/cidades";

let carregando: Promise<IndiceCidades> | null = null;

/** Baixa a lista do IBGE uma vez por visita (fica em cache no navegador). */
export function carregarCidades() {
  if (!carregando) {
    carregando = fetch("/api/cidades")
      .then((r) => {
        if (!r.ok) throw new Error(String(r.status));
        return r.json() as Promise<MunicipioCompacto[]>;
      })
      .then((lista) => IndiceCidades.deCompactos(lista))
      .catch((e) => {
        carregando = null;
        throw e;
      });
  }
  return carregando;
}

export function useCidades() {
  const [indice, setIndice] = useState<IndiceCidades | null>(null);
  const [falhou, setFalhou] = useState(false);
  useEffect(() => {
    let vivo = true;
    carregarCidades()
      .then((i) => vivo && setIndice(i))
      .catch(() => vivo && setFalhou(true));
    return () => {
      vivo = false;
    };
  }, []);
  return { indice, falhou };
}

/** Confere o texto do campo contra a lista do IBGE. */
export function conferirCidade(indice: IndiceCidades | null, texto: string): ResultadoCidade | null {
  if (!indice) return null;
  return indice.lerRotulo(texto);
}

const classeCampo =
  "mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20 aria-[invalid=true]:border-danger";

/**
 * Campo de cidade com sugestões da lista oficial do IBGE ("Nome - UF").
 * Aceita digitar com ou sem acento; só vale cidade que existe na lista.
 */
export function CampoCidade({
  id,
  name,
  rotulo = "Cidade",
  valor,
  aoMudar,
  erroExterno,
  autoFocus,
}: {
  id?: string;
  name?: string;
  rotulo?: string;
  valor: string;
  aoMudar: (texto: string, municipio: Municipio | null) => void;
  erroExterno?: string | null;
  autoFocus?: boolean;
}) {
  const gerado = useId();
  const campoId = id ?? `cidade-${gerado}`;
  const listaId = `${campoId}-lista`;
  const { indice, falhou } = useCidades();
  const [tocado, setTocado] = useState(false);
  const [filtro, setFiltro] = useState("");

  const resultado = valor.trim() ? conferirCidade(indice, valor) : null;
  const municipio = resultado?.tipo === "achou" ? resultado.municipio : null;
  const erro = erroExterno ?? (tocado && resultado && !municipio ? mensagemCidade(resultado) : null);

  // Só sugere depois de 2 letras, para a lista não pesar no celular.
  const sugestoes = useMemo(() => {
    if (!indice || filtro.length < 2) return [];
    const alvo = filtro
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase();
    const comeca: Municipio[] = [];
    const contem: Municipio[] = [];
    for (const m of indice.lista) {
      const n = m.nome
        .normalize("NFD")
        .replace(/[̀-ͯ]/g, "")
        .toLowerCase();
      if (n.startsWith(alvo)) comeca.push(m);
      else if (n.includes(alvo)) contem.push(m);
      if (comeca.length >= 30) break;
    }
    return [...comeca, ...contem].slice(0, 30);
  }, [indice, filtro]);

  return (
    <div>
      <label htmlFor={campoId} className="block text-sm font-medium">
        {rotulo}
      </label>
      <input
        id={campoId}
        name={name}
        type="text"
        value={valor}
        list={listaId}
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={80}
        placeholder="Comece a digitar a cidade"
        aria-invalid={!!erro}
        aria-describedby={erro ? `${campoId}-erro` : undefined}
        onChange={(e) => {
          const t = e.target.value;
          setFiltro(t.split(" - ")[0].trim());
          const r = conferirCidade(indice, t);
          aoMudar(t, r?.tipo === "achou" ? r.municipio : null);
        }}
        onBlur={() => setTocado(true)}
        className={classeCampo}
      />
      <datalist id={listaId}>
        {sugestoes.map((m) => (
          <option key={m.id} value={rotuloCidade(m)} />
        ))}
      </datalist>
      {municipio && <p className="mt-1 text-xs text-muted">✓ {rotuloCidade(municipio)}</p>}
      {erro && (
        <p id={`${campoId}-erro`} className="mt-1 text-sm text-danger">
          {erro}
        </p>
      )}
      {falhou && <p className="mt-1 text-xs text-muted">Não foi possível carregar a lista de cidades. Escreva no formato Cidade - UF.</p>}
    </div>
  );
}

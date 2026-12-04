"use client";

import { Loader2 } from "lucide-react";
import { useActionState, useState } from "react";
import { CampoCidade, useCidades } from "@/components/campo-cidade";
import { RAIOS_KM } from "@/lib/fornecedores/schema";
import { cadastrarFornecedor, type EstadoCadastro } from "../actions";

export type AreaComCategorias = { id: number; nome: string; categorias: { id: number; nome: string }[] };

const inicial: EstadoCadastro = { ok: false, mensagem: null };
const campo =
  "mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 outline-none focus:border-primary aria-[invalid=true]:border-danger";

function Erro({ id, texto }: { id: string; texto?: string }) {
  if (!texto) return null;
  return (
    <p id={id} className="mt-1 text-sm text-danger">
      {texto}
    </p>
  );
}

/** Cidade de qualquer lugar do Brasil, conferida na lista oficial do IBGE. Envia o código IBGE. */
function CidadeOndeAtende({ inicial, erro }: { inicial: string; erro?: string }) {
  const { indice } = useCidades();
  const [texto, setTexto] = useState(inicial);
  const r = indice && texto.trim() ? indice.lerRotulo(texto) : null;
  const codigo = r?.tipo === "achou" ? String(r.municipio.id) : "";
  return (
    <>
      <CampoCidade id="cidade" name="cidadeTexto" rotulo="Cidade onde atende" valor={texto} erroExterno={erro} aoMudar={(t) => setTexto(t)} />
      <input type="hidden" name="cidade" value={codigo} />
    </>
  );
}

export function FormularioFornecedor({ areas }: { areas: AreaComCategorias[] }) {
  const [estado, acao, enviando] = useActionState(cadastrarFornecedor, inicial);
  const v = estado.valores;
  const e = estado.erros ?? {};
  const [pessoa, setPessoa] = useState(v?.pessoa ?? "fisica");
  const juridica = pessoa === "juridica";

  return (
    // A chave muda a cada resposta para os campos voltarem com o que foi digitado.
    <form key={JSON.stringify(v ?? {})} action={acao} className="space-y-6" noValidate>
      <fieldset>
        <legend className="text-sm font-medium">Você atende como</legend>
        <div className="mt-2 grid grid-cols-2 gap-2">
          {[
            ["fisica", "Pessoa física (CPF)"],
            ["juridica", "Empresa (CNPJ)"],
          ].map(([valor, rotulo]) => (
            <label
              key={valor}
              className="flex cursor-pointer items-center gap-2 rounded-xl border border-border px-3 py-2.5 has-[:checked]:border-primary has-[:checked]:bg-surface-muted"
            >
              <input
                type="radio"
                name="pessoa"
                value={valor}
                defaultChecked={pessoa === valor}
                onChange={() => setPessoa(valor)}
              />
              <span className="text-sm">{rotulo}</span>
            </label>
          ))}
        </div>
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label htmlFor="nomePublico" className="text-sm font-medium">
            {juridica ? "Nome da empresa" : "Seu nome profissional"}
          </label>
          <input
            id="nomePublico"
            name="nomePublico"
            defaultValue={v?.nomePublico}
            maxLength={120}
            placeholder={juridica ? "Ex.: Refrigeração Bom Clima" : "Ex.: João Eletricista"}
            aria-invalid={!!e.nomePublico}
            aria-describedby="erro-nome"
            className={campo}
          />
          <Erro id="erro-nome" texto={e.nomePublico} />
        </div>

        <div>
          <label htmlFor="documento" className="text-sm font-medium">
            {juridica ? "CNPJ" : "CPF"}
          </label>
          <input
            id="documento"
            name="documento"
            defaultValue={v?.documento}
            inputMode="numeric"
            autoComplete="off"
            placeholder={juridica ? "00.000.000/0000-00" : "000.000.000-00"}
            aria-invalid={!!e.documento}
            aria-describedby="erro-documento ajuda-documento"
            className={campo}
          />
          <p id="ajuda-documento" className="mt-1 text-xs text-muted">
            Usado só para conferir o cadastro. Não aparece para os clientes.
          </p>
          <Erro id="erro-documento" texto={e.documento} />
        </div>

        <div>
          <label htmlFor="telefone" className="text-sm font-medium">
            Telefone ou WhatsApp
          </label>
          <input
            id="telefone"
            name="telefone"
            type="tel"
            defaultValue={v?.telefone}
            inputMode="tel"
            autoComplete="tel"
            placeholder="(64) 99999-0000"
            aria-invalid={!!e.telefone}
            aria-describedby="erro-telefone"
            className={campo}
          />
          <Erro id="erro-telefone" texto={e.telefone} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="emailContato" className="text-sm font-medium">
            E-mail de contato <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input
            id="emailContato"
            name="emailContato"
            type="email"
            defaultValue={v?.emailContato}
            autoComplete="email"
            aria-invalid={!!e.emailContato}
            aria-describedby="erro-email"
            className={campo}
          />
          <Erro id="erro-email" texto={e.emailContato} />
        </div>

        <div className="sm:col-span-2">
          <label htmlFor="descricao" className="text-sm font-medium">
            O que você faz <span className="font-normal text-muted">(opcional)</span>
          </label>
          <textarea
            id="descricao"
            name="descricao"
            rows={3}
            maxLength={1000}
            defaultValue={v?.descricao}
            placeholder="Conte em poucas linhas seus serviços, experiência e diferenciais."
            className={campo}
          />
        </div>
      </div>

      <fieldset aria-describedby="erro-categorias">
        <legend className="text-sm font-medium">Categorias que você atende</legend>
        <div className="mt-2 space-y-4">
          {areas.map((area) => (
            <div key={area.id}>
              <p className="text-xs font-semibold uppercase tracking-wide text-muted">{area.nome}</p>
              <div className="mt-1.5 flex flex-wrap gap-2">
                {area.categorias.map((c) => (
                  <label
                    key={c.id}
                    className="flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-sm has-[:checked]:border-primary has-[:checked]:bg-surface-muted"
                  >
                    <input
                      type="checkbox"
                      name="categorias"
                      value={c.id}
                      defaultChecked={v?.categorias.includes(String(c.id))}
                    />
                    {c.nome}
                  </label>
                ))}
              </div>
            </div>
          ))}
        </div>
        <Erro id="erro-categorias" texto={e.categorias} />
      </fieldset>

      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <CidadeOndeAtende inicial={v?.cidadeTexto ?? ""} erro={e.cidade} />
        </div>
        <div>
          <label htmlFor="raioKm" className="text-sm font-medium">
            Até que distância
          </label>
          <select id="raioKm" name="raioKm" defaultValue={v?.raioKm || "20"} className={campo}>
            {RAIOS_KM.map((r) => (
              <option key={r} value={r}>
                Até {r} km
              </option>
            ))}
          </select>
        </div>
      </div>

      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" name="atendeEmergencia" defaultChecked={v?.atendeEmergencia} className="mt-1" />
        <span>Atendo chamados urgentes no mesmo dia</span>
      </label>

      <div>
        <label className="flex items-start gap-2 text-sm text-muted">
          <input type="checkbox" name="declaracao" className="mt-1" aria-describedby="erro-declaracao" />
          <span>Declaro que as informações são verdadeiras e que posso prestar os serviços que escolhi.</span>
        </label>
        <Erro id="erro-declaracao" texto={e.declaracao} />
      </div>

      {estado.mensagem && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {estado.mensagem}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-cta px-4 py-2.5 font-semibold text-cta-foreground hover:bg-cta-hover disabled:opacity-60"
      >
        {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Enviar cadastro para análise
      </button>
    </form>
  );
}

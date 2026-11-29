"use client";

import { Loader2 } from "lucide-react";
import { useActionState } from "react";
import { VALIDADES_DIAS } from "@/lib/propostas/schema";
import { enviarProposta, type EstadoProposta } from "../actions";

const inicial: EstadoProposta = { ok: false, mensagem: null };
const campo =
  "mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 outline-none focus:border-primary aria-[invalid=true]:border-danger";

export type ValoresIniciais = {
  valor: string;
  prazoDias: string;
  descricao: string;
  condicoes: string;
};

function Erro({ id, texto }: { id: string; texto?: string }) {
  return texto ? (
    <p id={id} className="mt-1 text-sm text-danger">
      {texto}
    </p>
  ) : null;
}

export function FormularioProposta({
  oportunidadeId,
  iniciais,
}: {
  oportunidadeId: string;
  iniciais?: ValoresIniciais;
}) {
  const [estado, acao, enviando] = useActionState(enviarProposta, inicial);
  const v = estado.valores ?? iniciais;
  const e = estado.erros ?? {};

  return (
    <form key={JSON.stringify(estado.valores ?? {})} action={acao} className="space-y-4" noValidate>
      <input type="hidden" name="oportunidadeId" value={oportunidadeId} />
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="valor" className="text-sm font-medium">
            Valor total (R$)
          </label>
          <input
            id="valor"
            name="valor"
            inputMode="decimal"
            defaultValue={v?.valor}
            placeholder="450,00"
            aria-invalid={!!e.valor}
            aria-describedby="erro-valor"
            className={campo}
          />
          <Erro id="erro-valor" texto={e.valor} />
        </div>
        <div>
          <label htmlFor="prazoDias" className="text-sm font-medium">
            Resolve em quantos dias
          </label>
          <input
            id="prazoDias"
            name="prazoDias"
            type="number"
            min={0}
            max={365}
            inputMode="numeric"
            defaultValue={v?.prazoDias}
            placeholder="0 = no mesmo dia"
            aria-invalid={!!e.prazoDias}
            aria-describedby="erro-prazo"
            className={campo}
          />
          <Erro id="erro-prazo" texto={e.prazoDias} />
        </div>
      </div>
      <div>
        <label htmlFor="descricao" className="text-sm font-medium">
          O que está incluso
        </label>
        <textarea
          id="descricao"
          name="descricao"
          rows={4}
          maxLength={2000}
          defaultValue={v?.descricao}
          placeholder="Ex.: visita técnica, troca da peça, mão de obra e garantia de 90 dias."
          aria-invalid={!!e.descricao}
          aria-describedby="erro-descricao"
          className={campo}
        />
        <Erro id="erro-descricao" texto={e.descricao} />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="condicoes" className="text-sm font-medium">
            Forma de pagamento <span className="font-normal text-muted">(opcional)</span>
          </label>
          <input
            id="condicoes"
            name="condicoes"
            maxLength={500}
            defaultValue={v?.condicoes}
            placeholder="Ex.: Pix ou cartão em 2x"
            className={campo}
          />
        </div>
        <div>
          <label htmlFor="validadeDias" className="text-sm font-medium">
            Proposta vale por
          </label>
          <select id="validadeDias" name="validadeDias" defaultValue="7" className={campo}>
            {VALIDADES_DIAS.map((d) => (
              <option key={d} value={d}>
                {d} dias
              </option>
            ))}
          </select>
        </div>
      </div>

      {estado.mensagem && (
        <p
          role={estado.ok ? "status" : "alert"}
          className={`rounded-xl px-3 py-2 text-sm ${estado.ok ? "bg-accent-soft text-accent" : "bg-danger-soft text-danger"}`}
        >
          {estado.mensagem}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
      >
        {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        {iniciais ? "Atualizar proposta" : "Enviar proposta"}
      </button>
    </form>
  );
}

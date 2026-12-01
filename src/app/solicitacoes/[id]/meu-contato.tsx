"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { salvarMeuContato } from "./atendimento-actions";

const campo =
  "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base focus:border-primary focus:outline-none";

/** O cliente deixa o WhatsApp para a equipe ajudar a resolver o pedido. */
export function MeuContato({ pedidoId, nome }: { pedidoId: string; nome: string | null }) {
  const [valorNome, setNome] = useState(nome ?? "");
  const [telefone, setTelefone] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        setErro(null);
        iniciar(async () => {
          const r = await salvarMeuContato({ pedidoId, nome: valorNome, telefone });
          if (r.ok) router.refresh();
          else setErro(r.mensagem);
        });
      }}
      className="mt-5 rounded-2xl border border-primary/40 bg-surface-muted p-4 text-sm"
    >
      <p className="font-semibold">Quer ajuda para resolver mais rápido?</p>
      <p className="mt-1 text-muted">
        Deixe seu WhatsApp e a equipe Resolve Aqui chama você para ajudar com este pedido.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="font-medium">Seu nome</span>
          <input value={valorNome} onChange={(e) => setNome(e.target.value)} maxLength={120} required className={campo} />
        </label>
        <label className="block">
          <span className="font-medium">Seu WhatsApp</span>
          <input
            inputMode="tel"
            value={telefone}
            onChange={(e) => setTelefone(e.target.value)}
            placeholder="(64) 99999-0000"
            required
            className={campo}
          />
        </label>
      </div>
      {erro && (
        <p role="alert" className="mt-2 text-danger">
          {erro}
        </p>
      )}
      <button
        type="submit"
        disabled={pendente}
        className="mt-3 inline-flex items-center gap-2 rounded-full bg-cta px-4 py-2 font-semibold text-cta-foreground hover:bg-cta-hover disabled:opacity-60"
      >
        {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Quero que a equipe me chame
      </button>
    </form>
  );
}

"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { aceitarProposta } from "../actions";

/** Aceite em dois toques, porque não dá para desfazer. */
export function BotaoAceitar({
  propostaId,
  solicitacaoId,
  fornecedor,
}: {
  propostaId: string;
  solicitacaoId: string;
  fornecedor: string;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  if (!confirmando) {
    return (
      <button
        type="button"
        onClick={() => setConfirmando(true)}
        className="rounded-full bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary-hover"
      >
        Escolher esta proposta
      </button>
    );
  }

  return (
    <div className="space-y-2 rounded-2xl border border-primary p-3 text-sm">
      <p>
        Confirmar a escolha de <strong>{fornecedor}</strong>? As outras propostas serão recusadas e você recebe o
        telefone do fornecedor para combinar o serviço. Não dá para desfazer.
      </p>
      {erro && (
        <p role="alert" className="text-danger">
          {erro}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          disabled={pendente}
          onClick={() =>
            iniciar(async () => {
              const r = await aceitarProposta(propostaId, solicitacaoId);
              if (r.ok) router.refresh();
              else setErro(r.mensagem);
            })
          }
          className="inline-flex items-center gap-2 rounded-full bg-primary px-4 py-2 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Confirmar escolha
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() => {
            setConfirmando(false);
            setErro(null);
          }}
          className="rounded-full px-4 py-2 text-muted hover:bg-surface-muted"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}

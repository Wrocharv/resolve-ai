"use client";

import { Loader2, MessageCircle, Search } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { buscarPrestadores, marcarConvite } from "./actions";

const botao = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";

export function BuscaPrestadores({ pedidoId, termoInicial, jaBuscou }: { pedidoId: string; termoInicial: string; jaBuscou: boolean }) {
  const [termo, setTermo] = useState(termoInicial);
  const [aviso, setAviso] = useState<{ ok: boolean; texto: string } | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();
  const id = `termo-${pedidoId}`;

  return (
    <form
      className="space-y-2"
      onSubmit={(e) => {
        e.preventDefault();
        iniciar(async () => {
          const r = await buscarPrestadores({ pedidoId, termo });
          setAviso({ ok: r.ok, texto: r.mensagem ?? "" });
          if (r.ok) router.refresh();
        });
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        Procurar no Google Maps
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id={id}
          value={termo}
          onChange={(e) => setTermo(e.target.value)}
          placeholder="Ex.: conserto de geladeira"
          className="min-w-0 flex-1 rounded-full border border-border bg-surface px-4 py-2 text-sm outline-none focus:border-primary"
        />
        <button type="submit" disabled={pendente} className={`${botao} bg-primary text-primary-foreground hover:bg-primary-hover`}>
          {pendente ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Search className="h-4 w-4" aria-hidden="true" />}
          {jaBuscou ? "Buscar de novo" : "Buscar prestadores"}
        </button>
      </div>
      {aviso && (
        <p role={aviso.ok ? "status" : "alert"} className={`text-sm ${aviso.ok ? "text-muted" : "text-danger"}`}>
          {aviso.texto}
        </p>
      )}
    </form>
  );
}

export function AcoesPrestador({
  prestadorId,
  linkWhatsApp,
  status,
}: {
  prestadorId: string;
  linkWhatsApp: string | null;
  status: "encontrado" | "convidado" | "sem_whatsapp" | "pediu_sair";
}) {
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  const marcar = (novo: "convidado" | "sem_whatsapp" | "pediu_sair" | "encontrado") =>
    iniciar(async () => {
      const r = await marcarConvite({ prestadorId, status: novo });
      if (r.ok) router.refresh();
      else setErro(r.mensagem);
    });

  if (status === "pediu_sair") return <p className="text-sm text-muted">Pediu para não receber mais convites.</p>;

  return (
    <div className="space-y-1">
      <div className="flex flex-wrap gap-2">
        {linkWhatsApp && (
          <a
            href={linkWhatsApp}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              if (status !== "convidado") marcar("convidado");
            }}
            className={`${botao} ${status === "convidado" ? "border border-border hover:bg-surface-muted" : "bg-primary text-primary-foreground hover:bg-primary-hover"}`}
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            {status === "convidado" ? "Abrir conversa de novo" : "Enviar no WhatsApp"}
          </a>
        )}
        {status === "encontrado" && (
          <button type="button" disabled={pendente} onClick={() => marcar("sem_whatsapp")} className={`${botao} border border-border hover:bg-surface-muted`}>
            Não tem WhatsApp
          </button>
        )}
        {status === "sem_whatsapp" && (
          <button type="button" disabled={pendente} onClick={() => marcar("encontrado")} className={`${botao} border border-border hover:bg-surface-muted`}>
            Desfazer
          </button>
        )}
        <button
          type="button"
          disabled={pendente}
          onClick={() => marcar("pediu_sair")}
          className="rounded-full px-3 py-2 text-sm text-muted hover:bg-surface-muted"
        >
          Respondeu SAIR
        </button>
      </div>
      {erro && (
        <p role="alert" className="text-sm text-danger">
          {erro}
        </p>
      )}
    </div>
  );
}

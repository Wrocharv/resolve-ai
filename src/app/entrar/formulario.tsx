"use client";

import { Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState } from "react";
import { entrarComCodigo, entrarComEmail, type EstadoCodigo, type EstadoEntrar } from "./actions";

const inicial: EstadoEntrar = { ok: false, mensagem: null };

export function FormularioEmail({ destino }: { destino: string }) {
  const [estado, acao, enviando] = useActionState(entrarComEmail, inicial);

  if (estado.ok && estado.email) {
    return <FormularioCodigo email={estado.email} destino={estado.destino ?? destino} aviso={estado.mensagem} />;
  }

  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="destino" value={destino} />
      <div>
        <label htmlFor="email" className="text-sm font-medium">
          E-mail
        </label>
        <input
          id="email"
          name="email"
          type="email"
          required
          autoComplete="email"
          inputMode="email"
          placeholder="voce@exemplo.com"
          className="mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 outline-none focus:border-primary"
        />
      </div>

      <label className="flex items-start gap-2 text-sm text-muted">
        <input type="checkbox" name="aceite" required className="mt-1" />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" className="text-primary underline" target="_blank">
            Termos de Uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" className="text-primary underline" target="_blank">
            Política de Privacidade
          </Link>
          .
        </span>
      </label>

      {estado.mensagem && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {estado.mensagem}
        </p>
      )}

      <button
        type="submit"
        disabled={enviando}
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
      >
        {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Mail className="h-4 w-4" aria-hidden="true" />}
        Receber código de acesso
      </button>
    </form>
  );
}

const inicialCodigo: EstadoCodigo = { mensagem: null };

function FormularioCodigo({ email, destino, aviso }: { email: string; destino: string; aviso: string | null }) {
  const [estado, acao, enviando] = useActionState(entrarComCodigo, inicialCodigo);
  return (
    <div className="space-y-4">
      <div role="status" className="rounded-2xl bg-accent-soft p-4 text-sm">
        <p className="font-semibold">Confira seu e-mail</p>
        <p className="mt-1 text-muted">{aviso}</p>
        <p className="mt-1 text-muted">Não chegou? Olhe a pasta de spam ou lixo eletrônico.</p>
      </div>
      <form action={acao} className="space-y-4">
        <input type="hidden" name="email" value={email} />
        <input type="hidden" name="destino" value={destino} />
        <div>
          <label htmlFor="codigo" className="text-sm font-medium">
            Código do e-mail
          </label>
          <input
            id="codigo"
            name="codigo"
            required
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={12}
            placeholder="Ex.: 12345678"
            aria-describedby={estado.mensagem ? "erro-codigo" : undefined}
            className="mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-lg tracking-widest outline-none focus:border-primary"
          />
        </div>
        {estado.mensagem && (
          <p id="erro-codigo" role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            {estado.mensagem}
          </p>
        )}
        <button
          type="submit"
          disabled={enviando}
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-primary px-4 py-2.5 font-semibold text-primary-foreground hover:bg-primary-hover disabled:opacity-60"
        >
          {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Entrar com o código
        </button>
      </form>
    </div>
  );
}

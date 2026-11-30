"use client";

import { Eye, EyeOff, KeyRound, Loader2, Mail } from "lucide-react";
import Link from "next/link";
import { useActionState, useState } from "react";
import {
  definirSenha,
  entrarComCodigo,
  entrarComEmail,
  entrarComSenha,
  type EstadoCodigo,
  type EstadoEntrar,
  type EstadoSenha,
} from "./actions";

const classeCampo =
  "mt-1 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 outline-none focus:border-primary";
const classeBotao =
  "inline-flex w-full items-center justify-center gap-2 rounded-full bg-cta px-4 py-2.5 font-semibold text-cta-foreground hover:bg-cta-hover disabled:opacity-60";

function CampoSenha({ id, rotulo, autoComplete }: { id: string; rotulo: string; autoComplete: string }) {
  const [visivel, setVisivel] = useState(false);
  return (
    <div>
      <label htmlFor={id} className="text-sm font-medium">
        {rotulo}
      </label>
      <div className="relative">
        <input
          id={id}
          name={id}
          type={visivel ? "text" : "password"}
          required
          autoComplete={autoComplete}
          className={`${classeCampo} pr-12`}
        />
        <button
          type="button"
          onClick={() => setVisivel((v) => !v)}
          aria-label={visivel ? "Esconder senha" : "Mostrar senha"}
          className="absolute inset-y-0 right-0 flex items-center px-3.5 text-muted hover:text-foreground"
        >
          {visivel ? <EyeOff className="h-5 w-5" aria-hidden="true" /> : <Eye className="h-5 w-5" aria-hidden="true" />}
        </button>
      </div>
    </div>
  );
}

const inicialSenha: EstadoSenha = { mensagem: null };

/** Tela de entrada: e-mail e senha; quem não tem senha (ou esqueceu) recebe um código uma vez e cria a senha. */
export function FormularioEntrar({ destino }: { destino: string }) {
  const [modo, setModo] = useState<"senha" | "codigo">("senha");
  const [estado, acao, enviando] = useActionState(entrarComSenha, inicialSenha);

  if (modo === "codigo") {
    return (
      <div className="space-y-4">
        <p className="text-sm text-muted">
          Vamos mandar um código para o seu e-mail. Depois de digitar o código, você cria sua senha e não precisa mais
          abrir o e-mail para entrar.
        </p>
        <FormularioEmail destino={destino} />
        <button
          type="button"
          onClick={() => setModo("senha")}
          className="w-full text-center text-sm font-medium text-primary underline"
        >
          Voltar e entrar com senha
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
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
            autoComplete="username"
            // Após um erro o React limpa o formulário; o e-mail volta preenchido.
            key={estado.email ?? ""}
            defaultValue={estado.email}
            inputMode="email"
            placeholder="voce@exemplo.com"
            className={classeCampo}
          />
        </div>
        <CampoSenha id="senha" rotulo="Senha" autoComplete="current-password" />
        {estado.mensagem && (
          <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            {estado.mensagem}
          </p>
        )}
        <button type="submit" disabled={enviando} className={classeBotao}>
          {enviando ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <KeyRound className="h-4 w-4" aria-hidden="true" />}
          Entrar
        </button>
      </form>
      <button
        type="button"
        onClick={() => setModo("codigo")}
        className="w-full rounded-full border border-border bg-surface px-4 py-2.5 text-sm font-semibold hover:bg-surface-muted"
      >
        Primeira vez ou esqueceu a senha?
      </button>
    </div>
  );
}

/** Depois de entrar pelo código: cria (ou troca) a senha. */
export function FormularioNovaSenha({ destino }: { destino: string }) {
  const [estado, acao, enviando] = useActionState(definirSenha, inicialSenha);
  return (
    <form action={acao} className="space-y-4">
      <input type="hidden" name="destino" value={destino} />
      <CampoSenha id="senha" rotulo="Nova senha (mínimo 8 caracteres)" autoComplete="new-password" />
      <CampoSenha id="confirmacao" rotulo="Repita a nova senha" autoComplete="new-password" />
      {estado.mensagem && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {estado.mensagem}
        </p>
      )}
      <button type="submit" disabled={enviando} className={classeBotao}>
        {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
        Salvar senha
      </button>
      <Link href={destino} className="block text-center text-sm text-muted underline">
        Agora não
      </Link>
    </form>
  );
}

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
        className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-cta px-4 py-2.5 font-semibold text-cta-foreground hover:bg-cta-hover disabled:opacity-60"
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
          className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-cta px-4 py-2.5 font-semibold text-cta-foreground hover:bg-cta-hover disabled:opacity-60"
        >
          {enviando && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Entrar com o código
        </button>
      </form>
    </div>
  );
}

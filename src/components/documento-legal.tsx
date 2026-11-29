import { Cabecalho } from "@/components/cabecalho";
import { VERSAO_TERMOS } from "@/lib/legal";

export function DocumentoLegal({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-2xl flex-1 px-4 pb-16 pt-8 sm:px-6">
        <p role="note" className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning">
          Minuta sujeita à revisão jurídica antes do lançamento público. Versão {VERSAO_TERMOS}.
        </p>
        <h1 className="mt-6 text-2xl font-extrabold tracking-tight">{titulo}</h1>
        <div className="mt-4 space-y-4 leading-relaxed [&_h2]:mt-6 [&_h2]:text-lg [&_h2]:font-bold [&_li]:ml-5 [&_li]:list-disc">
          {children}
        </div>
      </main>
    </>
  );
}

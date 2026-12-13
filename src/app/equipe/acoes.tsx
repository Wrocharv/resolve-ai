"use client";

import { Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { atualizarTaxa, definirSituacaoFornecedor, type ResultadoEquipe } from "./actions";

export type Opcao = {
  rotulo: string;
  /** Texto do campo, quando a ação pede um (motivo ou referência). */
  campo?: { rotulo: string; obrigatorio: boolean; ajuda?: string };
  confirmar: string;
  aviso: string;
  executar: (texto: string) => Promise<ResultadoEquipe>;
  /** Botão em vermelho (ação que esconde ou apaga). */
  perigo?: boolean;
  destaque?: boolean;
};

const botao = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";

export function Acoes({ opcoes }: { opcoes: Opcao[] }) {
  const [aberta, setAberta] = useState<Opcao | null>(null);
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  if (!aberta) {
    return (
      <div className="flex flex-wrap gap-2">
        {opcoes.map((o) => (
          <button
            key={o.rotulo}
            type="button"
            onClick={() => {
              setAberta(o);
              setTexto("");
              setErro(null);
            }}
            className={`${botao} ${o.destaque ? "bg-cta text-cta-foreground hover:bg-cta-hover" : o.perigo ? "border border-danger text-danger hover:bg-danger-soft" : "border border-border hover:bg-surface-muted"}`}
          >
            {o.rotulo}
          </button>
        ))}
      </div>
    );
  }

  const idCampo = `campo-${aberta.rotulo.replace(/\W+/g, "-").toLowerCase()}`;
  return (
    <div className="space-y-2 rounded-2xl border border-primary p-3 text-sm">
      <p>{aberta.aviso}</p>
      {aberta.campo && (
        <div>
          <label htmlFor={idCampo} className="font-medium">
            {aberta.campo.rotulo}
            {!aberta.campo.obrigatorio && <span className="font-normal text-muted"> (opcional)</span>}
          </label>
          <textarea
            id={idCampo}
            rows={2}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            className="mt-1 block w-full rounded-xl border border-border bg-surface px-3 py-2 outline-none focus:border-primary"
          />
          {aberta.campo.ajuda && <p className="mt-1 text-xs text-muted">{aberta.campo.ajuda}</p>}
        </div>
      )}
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
              const r = await aberta.executar(texto);
              if (r.ok) {
                setAberta(null);
                router.refresh();
              } else setErro(r.mensagem);
            })
          }
          className={`${botao} ${aberta.perigo ? "bg-danger text-white hover:opacity-90" : "bg-cta text-cta-foreground hover:bg-cta-hover"}`}
        >
          {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {aberta.confirmar}
        </button>
        <button
          type="button"
          disabled={pendente}
          onClick={() => setAberta(null)}
          className="rounded-full px-4 py-2 text-muted hover:bg-surface-muted"
        >
          Voltar
        </button>
      </div>
    </div>
  );
}

export function AcoesFornecedor({
  fornecedorId,
  nome,
  status,
}: {
  fornecedorId: string;
  nome: string;
  status: "em_analise" | "aprovado" | "recusado" | "suspenso";
}) {
  const mudar = (novo: "aprovado" | "recusado" | "suspenso") => (motivo: string) =>
    definirSituacaoFornecedor({ fornecedorId, status: novo, motivo });
  const motivo = { rotulo: "Motivo", obrigatorio: true, ajuda: "O fornecedor vê este texto na área dele." };

  const aprovar: Opcao = {
    rotulo: status === "suspenso" ? "Reativar" : "Aprovar",
    confirmar: status === "suspenso" ? "Confirmar reativação" : "Confirmar aprovação",
    aviso: `${nome} passa a receber os pedidos da cidade e das categorias do cadastro, inclusive os abertos dos últimos 30 dias.`,
    executar: mudar("aprovado"),
    destaque: true,
  };
  const recusar: Opcao = {
    rotulo: "Recusar",
    campo: motivo,
    confirmar: "Confirmar recusa",
    aviso: `${nome} não recebe pedidos. Diga o que falta ou o que está errado.`,
    executar: mudar("recusado"),
  };
  const suspender: Opcao = {
    rotulo: "Suspender",
    campo: motivo,
    confirmar: "Confirmar suspensão",
    aviso: `${nome} deixa de receber pedidos novos e não consegue enviar propostas até ser reativado.`,
    executar: mudar("suspenso"),
  };

  const opcoes = status === "em_analise" ? [aprovar, recusar] : status === "aprovado" ? [suspender] : [aprovar];
  return <Acoes opcoes={opcoes} />;
}

export function AcoesTaxa({ taxaId, status, valor }: { taxaId: string; status: string; valor: string }) {
  const mudar = (novo: "paga" | "dispensada" | "estornada") => (referencia: string) =>
    atualizarTaxa({ taxaId, status: novo, referencia });

  if (status === "pendente") {
    return (
      <Acoes
        opcoes={[
          {
            rotulo: "Marcar como paga",
            campo: {
              rotulo: "Referência do pagamento",
              obrigatorio: false,
              ajuda: "Ex.: código do Pix ou data do depósito.",
            },
            confirmar: "Confirmar pagamento",
            aviso: `Confirme só depois de ver os ${valor} na conta. O telefone do fornecedor é liberado ao cliente na hora.`,
            executar: mudar("paga"),
            destaque: true,
          },
          {
            rotulo: "Dispensar",
            campo: { rotulo: "Motivo", obrigatorio: false },
            confirmar: "Confirmar dispensa",
            aviso: "A taxa deixa de ser cobrada e o telefone do fornecedor é liberado ao cliente.",
            executar: mudar("dispensada"),
          },
        ]}
      />
    );
  }
  if (status === "paga") {
    return (
      <Acoes
        opcoes={[
          {
            rotulo: "Registrar estorno",
            campo: { rotulo: "Motivo", obrigatorio: false },
            confirmar: "Confirmar estorno",
            aviso: `Use depois de devolver os ${valor} ao fornecedor. O telefone dele volta a ficar escondido para o cliente.`,
            executar: mudar("estornada"),
          },
        ]}
      />
    );
  }
  return null;
}

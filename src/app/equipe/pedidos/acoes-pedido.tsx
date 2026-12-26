"use client";

import type { Situacao } from "@/lib/equipe/pedidos";
import { Acoes, type Opcao } from "../acoes";
import { apagarPedido, definirSituacaoPedido, restaurarPedido } from "./actions";

/** Botões do pedido no painel: resolver/reabrir (equipe) e apagar/restaurar (só administrador). */
export function AcoesPedido({
  pedidoId,
  resumo,
  situacao,
  admin,
  bloqueioApagar,
  somenteApagar = false,
}: {
  pedidoId: string;
  resumo: string;
  situacao: Situacao;
  admin: boolean;
  bloqueioApagar: string | null;
  /** Na tela do pedido: só apagar/restaurar (resolver fica no painel da equipe). */
  somenteApagar?: boolean;
}) {
  const opcoes: Opcao[] = [];

  if (!somenteApagar && situacao === "aberto") {
    opcoes.push({
      rotulo: "Marcar como atendido / resolvido",
      confirmar: "Sim, está resolvido",
      aviso: `Tem certeza? "${resumo}" sai da lista de abertos e deixa de receber propostas. Dá para reabrir depois.`,
      executar: () => definirSituacaoPedido({ pedidoId, situacao: "resolvido" }),
      destaque: true,
    });
  }
  if (!somenteApagar && situacao === "resolvido") {
    opcoes.push({
      rotulo: "Reabrir pedido",
      confirmar: "Sim, reabrir",
      aviso: `Tem certeza? "${resumo}" volta para os abertos e os fornecedores podem mandar proposta de novo.`,
      executar: () => definirSituacaoPedido({ pedidoId, situacao: "aberto" }),
    });
  }
  if (admin && situacao === "apagado") {
    opcoes.push({
      rotulo: "Restaurar pedido",
      confirmar: "Sim, restaurar",
      aviso: `"${resumo}" volta exatamente para a situação que tinha antes de ser apagado.`,
      executar: () => restaurarPedido({ pedidoId }),
      destaque: true,
    });
  }
  if (admin && !bloqueioApagar && (situacao === "aberto" || situacao === "resolvido")) {
    opcoes.push({
      rotulo: "Apagar pedido",
      campo: { rotulo: "Motivo", obrigatorio: false, ajuda: "Ex.: pedido de teste. Fica no registro da auditoria." },
      confirmar: "Sim, apagar",
      aviso: `Tem certeza que quer apagar "${resumo}"? Ele some do painel e dos fornecedores. Nada é perdido: fica em "Apagados" e dá para restaurar.`,
      executar: (motivo) => apagarPedido({ pedidoId, motivo }),
      perigo: true,
    });
  }

  return (
    <div className="space-y-2">
      {!!opcoes.length && <Acoes opcoes={opcoes} />}
      {admin && bloqueioApagar && situacao !== "apagado" && <p className="text-xs text-muted">{bloqueioApagar}</p>}
    </div>
  );
}

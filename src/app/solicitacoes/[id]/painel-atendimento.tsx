"use client";

import { Loader2, MessageCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import {
  type EtapaAtendimento,
  linkWhatsAppComTexto,
  mensagemParaCliente,
  mensagemParaEntregador,
  NA_ENTREGA,
  normalizarTelefone,
  ROTULO_ETAPA,
} from "@/lib/atendimento/mensagens";
import { reais, telefoneFormatado } from "@/lib/propostas/formato";
import { salvarAtendimento } from "./atendimento-actions";

export type FichaParaPainel = {
  etapa: EtapaAtendimento;
  valor_fechado: number | null;
  observacoes: string | null;
  endereco_entrega: string | null;
  entregador_nome: string | null;
  entregador_telefone: string | null;
  taxa_entrega: number | null;
  cliente_nome: string | null;
  cliente_email: string | null;
  cliente_telefone: string | null;
};

const campo =
  "mt-1 w-full rounded-xl border border-border bg-surface px-3 py-2 text-base focus:border-primary focus:outline-none";
const botao = "inline-flex items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60";
const botaoPrincipal = `${botao} bg-cta text-cta-foreground hover:bg-cta-hover`;
const botaoSecundario = `${botao} border border-border hover:bg-surface-muted`;
const botaoWhatsApp = `${botao} bg-[#25D366] text-white hover:bg-[#1ebe5b]`;

const valorTexto = (v: number | null) => (v == null ? "" : v.toFixed(2).replace(".", ","));
const paraNumero = (t: string) => {
  const n = Number(t.replace(/\./g, "").replace(",", "."));
  return t.trim() && Number.isFinite(n) ? n : null;
};

/** Painel da equipe no pedido: falar com o cliente, fechar e mandar o entregador. */
export function PainelAtendimento({
  pedidoId,
  resumo,
  linkPedido,
  ficha,
}: {
  pedidoId: string;
  resumo: string;
  linkPedido: string;
  ficha: FichaParaPainel;
}) {
  const [aba, setAba] = useState<"cliente" | "entregador">(NA_ENTREGA.includes(ficha.etapa) ? "entregador" : "cliente");
  const [valor, setValor] = useState(valorTexto(ficha.valor_fechado));
  const [observacoes, setObservacoes] = useState(ficha.observacoes ?? "");
  const [endereco, setEndereco] = useState(ficha.endereco_entrega ?? "");
  const [entregador, setEntregador] = useState(ficha.entregador_nome ?? "");
  const [telefoneEntregador, setTelefoneEntregador] = useState(
    ficha.entregador_telefone ? telefoneFormatado(ficha.entregador_telefone) : "",
  );
  const [taxa, setTaxa] = useState(valorTexto(ficha.taxa_entrega));
  const [erro, setErro] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [pendente, iniciar] = useTransition();
  const router = useRouter();

  const fechado = NA_ENTREGA.includes(ficha.etapa);

  function salvar(etapa: EtapaAtendimento, mensagem: string) {
    setErro(null);
    setAviso(null);
    iniciar(async () => {
      const r = await salvarAtendimento({
        pedidoId,
        etapa,
        valorFechado: valor,
        observacoes,
        enderecoEntrega: endereco,
        entregadorNome: entregador,
        entregadorTelefone: telefoneEntregador,
        taxaEntrega: taxa,
      });
      if (!r.ok) return setErro(r.mensagem);
      setAviso(mensagem);
      if (NA_ENTREGA.includes(etapa)) setAba("entregador");
      router.refresh();
    });
  }

  const linkCliente = ficha.cliente_telefone
    ? linkWhatsAppComTexto(ficha.cliente_telefone, mensagemParaCliente({ nome: ficha.cliente_nome, resumo }))
    : null;
  const foneEntregador = normalizarTelefone(telefoneEntregador);
  const linkEntregador = foneEntregador
    ? linkWhatsAppComTexto(
        foneEntregador,
        mensagemParaEntregador({
          resumo,
          endereco: endereco.trim() || null,
          clienteNome: ficha.cliente_nome,
          clienteTelefone: ficha.cliente_telefone ? telefoneFormatado(ficha.cliente_telefone) : null,
          valor: paraNumero(valor),
          taxaEntrega: paraNumero(taxa),
          observacoes: observacoes.trim() || null,
          link: linkPedido,
        }),
      )
    : null;

  return (
    <section
      aria-label="Atendimento da equipe"
      className="mt-6 rounded-2xl border-2 border-primary/40 bg-surface-muted p-4 text-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold">Atendimento da equipe</p>
        <p className="rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
          {ROTULO_ETAPA[ficha.etapa]}
        </p>
      </div>
      <p className="mt-1 text-xs text-muted">Só a equipe vê este quadro. O cliente vê apenas a etapa do pedido.</p>

      <div role="tablist" className="mt-4 flex gap-1 rounded-full bg-surface p-1">
        {(
          [
            ["cliente", "Cliente e negociação"],
            ["entregador", "Entregador"],
          ] as const
        ).map(([id, rotulo]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={aba === id}
            onClick={() => setAba(id)}
            className={`flex-1 rounded-full px-3 py-2 font-semibold ${aba === id ? "bg-primary text-primary-foreground" : "text-muted hover:bg-surface-muted"}`}
          >
            {rotulo}
          </button>
        ))}
      </div>

      {aba === "cliente" && (
        <div role="tabpanel" className="mt-4 space-y-4">
          <div className="rounded-xl bg-surface p-3">
            <p className="font-semibold">{ficha.cliente_nome ?? "Cliente sem nome no cadastro"}</p>
            {ficha.cliente_telefone ? (
              <p className="mt-0.5">WhatsApp: {telefoneFormatado(ficha.cliente_telefone)}</p>
            ) : (
              <p className="mt-0.5 text-muted">O cliente ainda não deixou o WhatsApp. Já pedimos na página do pedido.</p>
            )}
            {ficha.cliente_email && (
              <p className="mt-0.5">
                E-mail:{" "}
                <a href={`mailto:${ficha.cliente_email}`} className="text-primary underline">
                  {ficha.cliente_email}
                </a>
              </p>
            )}
            {linkCliente && (
              <a
                href={linkCliente}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (ficha.etapa === "aguardando") salvar("negociando", "Marcado como negociando.");
                }}
                className={`${botaoWhatsApp} mt-3`}
              >
                <MessageCircle className="h-4 w-4" aria-hidden="true" />
                Chamar o cliente no WhatsApp
              </a>
            )}
          </div>

          <label className="block">
            <span className="font-medium">Valor fechado com o cliente (R$)</span>
            <input
              inputMode="decimal"
              value={valor}
              onChange={(e) => setValor(e.target.value)}
              placeholder="Ex.: 60,00"
              className={campo}
            />
          </label>
          <label className="block">
            <span className="font-medium">Anotações da negociação</span>
            <textarea
              value={observacoes}
              onChange={(e) => setObservacoes(e.target.value)}
              rows={3}
              maxLength={2000}
              placeholder="O que o cliente quer, de onde vem o produto, forma de pagamento…"
              className={campo}
            />
          </label>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pendente}
              onClick={() =>
                fechado
                  ? salvar(ficha.etapa, "Anotações salvas.")
                  : salvar("fechado", "Pedido fechado. Agora é com o entregador.")
              }
              className={botaoPrincipal}
            >
              {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              {fechado ? "Salvar" : "Fechado! Ir para o entregador"}
            </button>
            {!fechado && (
              <button
                type="button"
                disabled={pendente}
                onClick={() => salvar("negociando", "Anotações salvas.")}
                className={botaoSecundario}
              >
                Salvar como negociando
              </button>
            )}
            {ficha.etapa !== "perdido" && ficha.etapa !== "entregue" && (
              <button
                type="button"
                disabled={pendente}
                onClick={() => salvar("perdido", "Marcado como perdido. Os fornecedores continuam podendo mandar proposta.")}
                className={`${botao} text-muted hover:bg-surface`}
              >
                Cliente desistiu
              </button>
            )}
          </div>
        </div>
      )}

      {aba === "entregador" && (
        <div role="tabpanel" className="mt-4 space-y-4">
          {!fechado && (
            <p className="rounded-xl bg-surface p-3">
              Primeiro feche com o cliente na aba &quot;Cliente e negociação&quot;. Depois os dados da entrega ficam aqui.
            </p>
          )}
          {ficha.valor_fechado != null && (
            <p className="rounded-xl bg-surface p-3">
              Valor fechado: <strong>{reais.format(ficha.valor_fechado)}</strong>
              {ficha.taxa_entrega ? ` + entrega ${reais.format(ficha.taxa_entrega)}` : ""}
            </p>
          )}
          <label className="block">
            <span className="font-medium">Endereço de entrega</span>
            <input
              value={endereco}
              onChange={(e) => setEndereco(e.target.value)}
              maxLength={300}
              placeholder="Rua, número, bairro e referência"
              className={campo}
            />
          </label>
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="block">
              <span className="font-medium">Nome do entregador</span>
              <input
                value={entregador}
                onChange={(e) => setEntregador(e.target.value)}
                maxLength={120}
                className={campo}
              />
            </label>
            <label className="block">
              <span className="font-medium">WhatsApp do entregador</span>
              <input
                inputMode="tel"
                value={telefoneEntregador}
                onChange={(e) => setTelefoneEntregador(e.target.value)}
                placeholder="(64) 99999-0000"
                className={campo}
              />
            </label>
          </div>
          <label className="block sm:w-1/2">
            <span className="font-medium">Taxa de entrega (R$)</span>
            <input
              inputMode="decimal"
              value={taxa}
              onChange={(e) => setTaxa(e.target.value)}
              placeholder="Ex.: 8,00"
              className={campo}
            />
          </label>

          {fechado && (
            <div className="flex flex-wrap gap-2">
              {linkEntregador && (
                <a href={linkEntregador} target="_blank" rel="noopener noreferrer" className={botaoWhatsApp}>
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  Mandar a entrega no WhatsApp do entregador
                </a>
              )}
              {ficha.etapa === "fechado" && (
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => salvar("em_entrega", "Marcado: saiu para entrega.")}
                  className={botaoPrincipal}
                >
                  {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Saiu para entrega
                </button>
              )}
              {ficha.etapa === "em_entrega" && (
                <button
                  type="button"
                  disabled={pendente}
                  onClick={() => salvar("entregue", "Pedido entregue. Parabéns!")}
                  className={botaoPrincipal}
                >
                  {pendente && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
                  Entregue
                </button>
              )}
              <button
                type="button"
                disabled={pendente}
                onClick={() => salvar(ficha.etapa, "Dados da entrega salvos.")}
                className={botaoSecundario}
              >
                Salvar dados
              </button>
            </div>
          )}
        </div>
      )}

      {erro && (
        <p role="alert" className="mt-3 text-danger">
          {erro}
        </p>
      )}
      {aviso && !erro && (
        <p role="status" className="mt-3 font-medium text-primary">
          {aviso}
        </p>
      )}
    </section>
  );
}

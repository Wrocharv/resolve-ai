// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  aoReabrir,
  aoRestaurar,
  apagarPedidoSchema,
  detalhesAoApagar,
  detalhesAoResolver,
  motivoParaNaoApagar,
  motivoParaNaoResolver,
  situacaoDoPedido,
} from "@/lib/equipe/pedidos";

const refresh = vi.fn();
const apagarPedido = vi.fn();
const restaurarPedido = vi.fn();
const definirSituacaoPedido = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/equipe/pedidos/actions", () => ({
  apagarPedido: (...a: unknown[]) => apagarPedido(...a),
  restaurarPedido: (...a: unknown[]) => restaurarPedido(...a),
  definirSituacaoPedido: (...a: unknown[]) => definirSituacaoPedido(...a),
}));
vi.mock("@/app/equipe/actions", () => ({ definirSituacaoFornecedor: vi.fn(), atualizarTaxa: vi.fn() }));
const { AcoesPedido } = await import("@/app/equipe/pedidos/acoes-pedido");

const id = "00000000-0000-4000-8000-000000000009";
const agora = "2026-12-13T12:00:00.000Z";

describe("regras de apagar e resolver pedido", () => {
  it("apagar guarda a situação anterior e restaurar devolve a mesma", () => {
    const original = { origem: "assistente_ia", localizacao_informada: "Rio Verde - GO" };
    const apagado = detalhesAoApagar(original, { em: agora, por: "u1", status_anterior: "em_negociacao", motivo: "teste" });
    expect(situacaoDoPedido("cancelada", apagado)).toBe("apagado");
    expect(apagado.localizacao_informada).toBe("Rio Verde - GO");

    const volta = aoRestaurar(apagado, "u2", agora)!;
    expect(volta.status).toBe("em_negociacao");
    expect(volta.detalhes).not.toHaveProperty("arquivo");
    expect(volta.detalhes.arquivo_historico).toHaveLength(1);
    expect(volta.detalhes.origem).toBe("assistente_ia");
    expect(situacaoDoPedido(volta.status, volta.detalhes)).toBe("aberto");
  });

  it("não restaura pedido cancelado pelo próprio cliente", () => {
    expect(situacaoDoPedido("cancelada", {})).toBe("cancelado");
    expect(aoRestaurar({}, "u1", agora)).toBeNull();
  });

  it("não apaga pedido com proposta aceita ou taxa", () => {
    const base = { status: "publicada" as const, detalhes: {}, propostasAceitas: 0, taxas: 0 };
    expect(motivoParaNaoApagar(base)).toBeNull();
    expect(motivoParaNaoApagar({ ...base, propostasAceitas: 1 })).toMatch(/resolvido/);
    expect(motivoParaNaoApagar({ ...base, taxas: 1 })).toMatch(/taxa/);
    expect(motivoParaNaoApagar({ ...base, status: "cancelada" })).toMatch(/cliente cancelou/);
  });

  it("resolver e reabrir voltam para a situação de antes", () => {
    expect(motivoParaNaoResolver("publicada")).toBeNull();
    expect(motivoParaNaoResolver("cancelada")).not.toBeNull();
    const resolvido = detalhesAoResolver({ a: 1 }, { em: agora, por: "u1", status_anterior: "contratada" });
    expect(situacaoDoPedido("concluida", resolvido)).toBe("resolvido");
    const reaberto = aoReabrir(resolvido);
    expect(reaberto.status).toBe("contratada");
    expect(reaberto.detalhes).toEqual({ a: 1 });
    expect(aoReabrir({}).status).toBe("publicada");
  });

  it("motivo de apagar é opcional e curto", () => {
    expect(apagarPedidoSchema.safeParse({ pedidoId: id }).success).toBe(true);
    expect(apagarPedidoSchema.safeParse({ pedidoId: id, motivo: "x".repeat(301) }).success).toBe(false);
    expect(apagarPedidoSchema.safeParse({ pedidoId: "1" }).success).toBe(false);
  });
});

describe("botões do pedido no painel", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("apagar pergunta antes e manda o motivo", async () => {
    apagarPedido.mockResolvedValue({ ok: true });
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="aberto" admin bloqueioApagar={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Apagar pedido" }));
    expect(apagarPedido).not.toHaveBeenCalled();
    expect(screen.getByText(/Tem certeza que quer apagar "Tinta"/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Motivo/), { target: { value: "pedido de teste" } });
    fireEvent.click(screen.getByRole("button", { name: "Sim, apagar" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(apagarPedido).toHaveBeenCalledWith({ pedidoId: id, motivo: "pedido de teste" });
  });

  it("marca como resolvido depois de confirmar", async () => {
    definirSituacaoPedido.mockResolvedValue({ ok: true });
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="aberto" admin={false} bloqueioApagar={null} />);
    expect(screen.queryByRole("button", { name: "Apagar pedido" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Marcar como atendido / resolvido" }));
    fireEvent.click(screen.getByRole("button", { name: "Sim, está resolvido" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(definirSituacaoPedido).toHaveBeenCalledWith({ pedidoId: id, situacao: "resolvido" });
  });

  it("mostra o erro do servidor e não atualiza", async () => {
    apagarPedido.mockResolvedValue({ ok: false, mensagem: "Só administradores podem apagar pedidos." });
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="aberto" admin bloqueioApagar={null} />);
    fireEvent.click(screen.getByRole("button", { name: "Apagar pedido" }));
    fireEvent.click(screen.getByRole("button", { name: "Sim, apagar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Só administradores");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("apagado só mostra restaurar; bloqueado explica o motivo", () => {
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="apagado" admin bloqueioApagar="x" />);
    expect(screen.getByRole("button", { name: "Restaurar pedido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apagar pedido" })).not.toBeInTheDocument();
    cleanup();
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="aberto" admin bloqueioApagar="Tem proposta aceita." />);
    expect(screen.queryByRole("button", { name: "Apagar pedido" })).not.toBeInTheDocument();
    expect(screen.getByText("Tem proposta aceita.")).toBeInTheDocument();
  });
});

describe("abas da lista de pedidos", () => {
  it("'Todos' não mostra os apagados; eles ficam só na aba Apagados", async () => {
    const { passaNoFiltro } = await import("@/lib/equipe/pedidos");
    expect(passaNoFiltro("aberto", "todos")).toBe(true);
    expect(passaNoFiltro("resolvido", "todos")).toBe(true);
    expect(passaNoFiltro("apagado", "todos")).toBe(false);
    expect(passaNoFiltro("apagado", "apagado")).toBe(true);
    expect(passaNoFiltro("apagado", "aberto")).toBe(false);
  });
});

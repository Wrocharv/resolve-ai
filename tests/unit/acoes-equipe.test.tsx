// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const definirSituacaoFornecedor = vi.fn();
const atualizarTaxa = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/equipe/actions", () => ({
  definirSituacaoFornecedor: (...a: unknown[]) => definirSituacaoFornecedor(...a),
  atualizarTaxa: (...a: unknown[]) => atualizarTaxa(...a),
}));
const { AcoesFornecedor, AcoesTaxa } = await import("@/app/equipe/acoes");

const id = "00000000-0000-4000-8000-000000000001";

describe("ações da equipe", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("aprova depois de confirmar", async () => {
    definirSituacaoFornecedor.mockResolvedValue({ ok: true });
    render(<AcoesFornecedor fornecedorId={id} nome="Frio Bom" status="em_analise" />);
    fireEvent.click(screen.getByRole("button", { name: "Aprovar" }));
    expect(definirSituacaoFornecedor).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar aprovação" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(definirSituacaoFornecedor).toHaveBeenCalledWith({ fornecedorId: id, status: "aprovado", motivo: "" });
  });

  it("recusa com motivo e mostra o erro do servidor", async () => {
    definirSituacaoFornecedor.mockResolvedValue({ ok: false, mensagem: "Explique o motivo em poucas palavras." });
    render(<AcoesFornecedor fornecedorId={id} nome="Frio Bom" status="em_analise" />);
    fireEvent.click(screen.getByRole("button", { name: "Recusar" }));
    fireEvent.change(screen.getByLabelText("Motivo"), { target: { value: "ok" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar recusa" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Explique o motivo");
    expect(definirSituacaoFornecedor).toHaveBeenCalledWith({ fornecedorId: id, status: "recusado", motivo: "ok" });
    expect(refresh).not.toHaveBeenCalled();
  });

  it("mostra só as ações que fazem sentido para cada situação", () => {
    render(<AcoesFornecedor fornecedorId={id} nome="Frio Bom" status="aprovado" />);
    expect(screen.getByRole("button", { name: "Suspender" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Aprovar" })).not.toBeInTheDocument();
    cleanup();
    render(<AcoesFornecedor fornecedorId={id} nome="Frio Bom" status="suspenso" />);
    expect(screen.getByRole("button", { name: "Reativar" })).toBeInTheDocument();
    cleanup();
    const { container } = render(<AcoesTaxa taxaId={id} status="dispensada" valor="R$ 15,00" />);
    expect(container).toBeEmptyDOMElement();
  });

  it("marca a taxa como paga com a referência", async () => {
    atualizarTaxa.mockResolvedValue({ ok: true });
    render(<AcoesTaxa taxaId={id} status="pendente" valor="R$ 15,00" />);
    fireEvent.click(screen.getByRole("button", { name: "Marcar como paga" }));
    expect(screen.getByText(/R\$ 15,00 na conta/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Referência do pagamento/), { target: { value: "Pix 123" } });
    fireEvent.click(screen.getByRole("button", { name: "Confirmar pagamento" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(atualizarTaxa).toHaveBeenCalledWith({ taxaId: id, status: "paga", referencia: "Pix 123" });
  });
});

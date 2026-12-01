// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const refresh = vi.fn();
const aceitarProposta = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/solicitacoes/actions", () => ({ aceitarProposta: (...a: unknown[]) => aceitarProposta(...a) }));
const { BotaoAceitar } = await import("@/app/solicitacoes/[id]/aceitar");

describe("<BotaoAceitar />", () => {
  afterEach(() => {
    cleanup();
    refresh.mockReset();
    aceitarProposta.mockReset();
  });

  it("pede confirmação antes de aceitar", async () => {
    aceitarProposta.mockResolvedValue({ ok: true });
    render(<BotaoAceitar propostaId="p1" solicitacaoId="s1" fornecedor="Frio Bom" />);
    fireEvent.click(screen.getByRole("button", { name: "Escolher esta proposta" }));
    expect(aceitarProposta).not.toHaveBeenCalled();
    expect(screen.getByText(/Não dá para desfazer/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Confirmar escolha" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(aceitarProposta).toHaveBeenCalledWith("p1", "s1");
  });

  it("mostra o erro e permite voltar", async () => {
    aceitarProposta.mockResolvedValue({ ok: false, mensagem: "Esta proposta não pode mais ser aceita." });
    render(<BotaoAceitar propostaId="p1" solicitacaoId="s1" fornecedor="Frio Bom" />);
    fireEvent.click(screen.getByRole("button", { name: "Escolher esta proposta" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar escolha" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("não pode mais ser aceita");
    // O erro pode aparecer antes de a transição terminar; "Voltar" fica desativado até lá.
    await waitFor(() => expect(screen.getByRole("button", { name: "Voltar" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Voltar" }));
    expect(screen.getByRole("button", { name: "Escolher esta proposta" })).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { mensagemParaEntregador, normalizarTelefone } from "@/lib/atendimento/mensagens";

const refresh = vi.fn();
const salvarAtendimento = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));
vi.mock("@/app/solicitacoes/[id]/atendimento-actions", () => ({
  salvarAtendimento: (...a: unknown[]) => salvarAtendimento(...a),
}));
const { PainelAtendimento } = await import("@/app/solicitacoes/[id]/painel-atendimento");

const fichaVazia = {
  etapa: "aguardando" as const,
  valor_fechado: null,
  observacoes: null,
  endereco_entrega: null,
  entregador_nome: null,
  entregador_telefone: null,
  taxa_entrega: null,
  cliente_nome: "Maria Souza",
  cliente_email: "maria@teste.local",
  cliente_telefone: "64999990001",
};

describe("mensagens do atendimento", () => {
  it("normaliza telefones brasileiros", () => {
    expect(normalizarTelefone("(64) 99999-0001")).toBe("64999990001");
    expect(normalizarTelefone("+55 64 99999-0001")).toBe("64999990001");
    expect(normalizarTelefone("064 3621-0000")).toBe("6436210000");
    expect(normalizarTelefone("9999")).toBeNull();
  });

  it("monta a mensagem do entregador com valor, taxa e endereço", () => {
    const m = mensagemParaEntregador({
      resumo: "Pizza grande",
      endereco: "Rua 1, Gameleira",
      clienteNome: "Maria",
      clienteTelefone: "(64) 99999-0001",
      valor: 60,
      taxaEntrega: 8,
      observacoes: null,
      link: "https://x/solicitacoes/1",
    });
    expect(m).toContain("Endereço: Rua 1, Gameleira");
    expect(m).toMatch(/R\$\s?60,00 \+ entrega R\$\s?8,00 = R\$\s?68,00/);
  });
});

describe("<PainelAtendimento />", () => {
  afterEach(() => {
    cleanup();
    refresh.mockReset();
    salvarAtendimento.mockReset();
  });

  it("mostra o WhatsApp do cliente com a mensagem pronta", () => {
    render(<PainelAtendimento pedidoId="p1" resumo="Pizza grande" linkPedido="https://x" ficha={fichaVazia} />);
    const link = screen.getByRole("link", { name: /Chamar o cliente no WhatsApp/ });
    expect(link.getAttribute("href")).toMatch(/^https:\/\/wa\.me\/5564999990001\?text=Ol%C3%A1%2C%20Maria/);
  });

  it("fecha o pedido e passa para a aba do entregador", async () => {
    salvarAtendimento.mockResolvedValue({ ok: true });
    render(<PainelAtendimento pedidoId="p1" resumo="Pizza grande" linkPedido="https://x" ficha={fichaVazia} />);
    fireEvent.change(screen.getByLabelText(/Valor fechado/), { target: { value: "60,00" } });
    fireEvent.click(screen.getByRole("button", { name: /Fechado! Ir para o entregador/ }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(salvarAtendimento).toHaveBeenCalledWith(expect.objectContaining({ pedidoId: "p1", etapa: "fechado", valorFechado: "60,00" }));
    expect(screen.getByRole("tab", { name: "Entregador" })).toHaveAttribute("aria-selected", "true");
  });

  it("depois de fechado, salvar a negociação não volta a etapa", async () => {
    salvarAtendimento.mockResolvedValue({ ok: true });
    render(
      <PainelAtendimento
        pedidoId="p1"
        resumo="Pizza"
        linkPedido="https://x"
        ficha={{ ...fichaVazia, etapa: "em_entrega", valor_fechado: 60 }}
      />,
    );
    fireEvent.click(screen.getByRole("tab", { name: "Cliente e negociação" }));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await vi.waitFor(() => expect(salvarAtendimento).toHaveBeenCalled());
    expect(salvarAtendimento.mock.calls[0][0].etapa).toBe("em_entrega");
  });

  it("mostra o erro do servidor", async () => {
    salvarAtendimento.mockResolvedValue({ ok: false, mensagem: "Informe o valor fechado com o cliente." });
    render(<PainelAtendimento pedidoId="p1" resumo="Pizza" linkPedido="https://x" ficha={fichaVazia} />);
    fireEvent.click(screen.getByRole("button", { name: /Fechado!/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("valor fechado");
  });
});

describe("aviso a fornecedor cadastrado", async () => {
  const { mensagemCadastrado } = await import("@/lib/convites/ranking");
  it("leva o link da oportunidade", () => {
    const m = mensagemCadastrado({ nome: "Pizzaria Boa Massa Ltda ME", resumo: "Pizza grande", link: "https://x/fornecedor/oportunidades/1" });
    expect(m).toContain("Olá, Pizzaria Boa Massa!");
    expect(m).toContain('"Pizza grande"');
    expect(m).toContain("https://x/fornecedor/oportunidades/1");
  });
});

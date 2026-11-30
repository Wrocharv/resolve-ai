// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const entrarComEmail = vi.fn();
const entrarComCodigo = vi.fn();
const entrarComSenha = vi.fn();
vi.mock("@/app/entrar/actions", () => ({
  entrarComSenha: (...a: unknown[]) => entrarComSenha(...a),
  definirSenha: vi.fn(),
  entrarComEmail: (...a: unknown[]) => entrarComEmail(...a),
  entrarComCodigo: (...a: unknown[]) => entrarComCodigo(...a),
}));
const { FormularioEmail, FormularioEntrar } = await import("@/app/entrar/formulario");

describe("<FormularioEmail />", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("depois de enviar o e-mail, pede o código", async () => {
    entrarComEmail.mockResolvedValue({
      ok: true,
      mensagem: "Enviamos um e-mail para ana@exemplo.com.",
      email: "ana@exemplo.com",
      destino: "/equipe",
    });
    entrarComCodigo.mockResolvedValue({
      mensagem: "Código incorreto ou vencido. Confira o último e-mail ou peça um novo.",
    });
    render(<FormularioEmail destino="/equipe" />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "ana@exemplo.com" } });
    fireEvent.click(screen.getByRole("checkbox"));
    fireEvent.click(screen.getByRole("button", { name: "Receber código de acesso" }));
    const campo = await screen.findByLabelText("Código do e-mail");
    fireEvent.change(campo, { target: { value: "12345678" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar com o código" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("incorreto ou vencido");
    const enviado = entrarComCodigo.mock.calls[0][1] as FormData;
    expect([enviado.get("email"), enviado.get("codigo"), enviado.get("destino")]).toEqual([
      "ana@exemplo.com",
      "12345678",
      "/equipe",
    ]);
  });
});

describe("<FormularioEntrar />", () => {
  afterEach(() => {
    cleanup();
    vi.resetAllMocks();
  });

  it("entra com e-mail e senha, sem pedir código", async () => {
    entrarComSenha.mockResolvedValue({ mensagem: "E-mail ou senha incorretos." });
    render(<FormularioEntrar destino="/solicitacoes" />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "ana@exemplo.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "segredo123" } });
    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("incorretos");
    const enviado = entrarComSenha.mock.calls[0][1] as FormData;
    expect([enviado.get("email"), enviado.get("senha"), enviado.get("destino")]).toEqual([
      "ana@exemplo.com",
      "segredo123",
      "/solicitacoes",
    ]);
    expect(entrarComEmail).not.toHaveBeenCalled();
  });

  it("mostra e esconde a senha", () => {
    render(<FormularioEntrar destino="/" />);
    const campo = screen.getByLabelText("Senha");
    expect(campo).toHaveAttribute("type", "password");
    fireEvent.click(screen.getByRole("button", { name: "Mostrar senha" }));
    expect(campo).toHaveAttribute("type", "text");
  });

  it("quem não tem senha pede o código", () => {
    render(<FormularioEntrar destino="/" />);
    fireEvent.click(screen.getByRole("button", { name: "Primeira vez ou esqueceu a senha?" }));
    expect(screen.getByRole("button", { name: "Receber código de acesso" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Voltar e entrar com senha" }));
    expect(screen.getByLabelText("Senha")).toBeInTheDocument();
  });
});

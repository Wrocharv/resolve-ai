// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const entrarComEmail = vi.fn();
const entrarComCodigo = vi.fn();
vi.mock("@/app/entrar/actions", () => ({
  entrarComEmail: (...a: unknown[]) => entrarComEmail(...a),
  entrarComCodigo: (...a: unknown[]) => entrarComCodigo(...a),
}));
const { FormularioEmail } = await import("@/app/entrar/formulario");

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

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/fornecedor/actions", () => ({ cadastrarFornecedor: vi.fn() }));
const { FormularioFornecedor } = await import("@/app/fornecedor/cadastro/formulario");

const areas = [{ id: 1, nome: "Casa e manutenção", categorias: [{ id: 1, nome: "Elétrica" }, { id: 2, nome: "Hidráulica" }] }];

describe("<FormularioFornecedor />", () => {
  afterEach(cleanup);

  it("mostra as categorias do catálogo e o campo de cidade (qualquer cidade do Brasil)", () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify([[5208707, "Goiânia", "GO"]]))));
    render(<FormularioFornecedor areas={areas} />);
    expect(screen.getByRole("checkbox", { name: "Elétrica" })).toBeInTheDocument();
    expect(screen.getByLabelText("Cidade onde atende")).toHaveValue("");
    expect(screen.getByLabelText("CPF")).toBeInTheDocument();
  });

  it("troca CPF por CNPJ ao escolher empresa", () => {
    render(<FormularioFornecedor areas={areas} />);
    fireEvent.click(screen.getByRole("radio", { name: "Empresa (CNPJ)" }));
    expect(screen.getByLabelText("CNPJ")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome da empresa")).toBeInTheDocument();
  });
});

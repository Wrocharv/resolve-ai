// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/app/fornecedor/actions", () => ({ cadastrarFornecedor: vi.fn() }));
const { FormularioFornecedor } = await import("@/app/fornecedor/cadastro/formulario");

const areas = [{ id: 1, nome: "Casa e manutenção", categorias: [{ id: 1, nome: "Elétrica" }, { id: 2, nome: "Hidráulica" }] }];
const cidades = [{ id: 5218805, nome: "Rio Verde", uf: "GO" }];

describe("<FormularioFornecedor />", () => {
  afterEach(cleanup);

  it("mostra as categorias do catálogo e a cidade ativa", () => {
    render(<FormularioFornecedor areas={areas} cidades={cidades} />);
    expect(screen.getByRole("checkbox", { name: "Elétrica" })).toBeInTheDocument();
    expect(screen.getByRole("option", { name: "Rio Verde - GO" })).toBeInTheDocument();
    expect(screen.getByLabelText("CPF")).toBeInTheDocument();
  });

  it("troca CPF por CNPJ ao escolher empresa", () => {
    render(<FormularioFornecedor areas={areas} cidades={cidades} />);
    fireEvent.click(screen.getByRole("radio", { name: "Empresa (CNPJ)" }));
    expect(screen.getByLabelText("CNPJ")).toBeInTheDocument();
    expect(screen.getByLabelText("Nome da empresa")).toBeInTheDocument();
  });
});

// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Assistente } from "@/components/assistente";
import { demandaExemplo } from "./fixtures";

function respostaJson(status: number, corpo: unknown) {
  return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } }));
}

describe("<Assistente />", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("preenche o campo ao clicar num exemplo", () => {
    render(<Assistente />);
    fireEvent.click(screen.getByRole("button", { name: "Preciso de um eletricista ainda hoje" }));
    expect(screen.getByLabelText("Descreva o que você precisa")).toHaveValue("Preciso de um eletricista ainda hoje");
  });

  it("não permite enviar pedido vazio", () => {
    render(<Assistente />);
    expect(screen.getByRole("button", { name: "Enviar pedido" })).toBeDisabled();
  });

  it("mostra a demanda e as perguntas devolvidas pela IA", async () => {
    const fetchFalso = vi.fn(() => respostaJson(200, { demanda: demandaExemplo() }));
    vi.stubGlobal("fetch", fetchFalso);
    render(<Assistente />);
    fireEvent.change(screen.getByLabelText("Descreva o que você precisa"), {
      target: { value: "Minha geladeira parou" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));

    expect(await screen.findByRole("heading", { name: "Conserto de geladeira que parou de gelar" })).toBeInTheDocument();
    expect(screen.getByText("Qual a marca e o modelo da geladeira?")).toBeInTheDocument();
    expect(screen.getByText(/Interpretado pela IA/)).toBeInTheDocument();
    const corpo = JSON.parse((fetchFalso.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(corpo).toEqual({ mensagens: [{ papel: "usuario", texto: "Minha geladeira parou" }], imagens: [] });
  });

  it("mostra o erro real do servidor quando a IA não está configurada", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(() =>
        respostaJson(503, {
          erro: { codigo: "ia_nao_configurada", mensagem: "O assistente de IA ainda não está configurado neste ambiente." },
        }),
      ),
    );
    render(<Assistente />);
    fireEvent.change(screen.getByLabelText("Descreva o que você precisa"), { target: { value: "Oi" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ainda não está configurado");
    expect(screen.queryByText(/Interpretado pela IA/)).not.toBeInTheDocument();
  });

  it("envia o histórico na segunda rodada", async () => {
    const fetchFalso = vi.fn(() => respostaJson(200, { demanda: demandaExemplo() }));
    vi.stubGlobal("fetch", fetchFalso);
    render(<Assistente />);
    const campo = screen.getByLabelText("Descreva o que você precisa");
    fireEvent.change(campo, { target: { value: "Geladeira parou" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    await screen.findByText(/Interpretado pela IA/);
    fireEvent.change(campo, { target: { value: "Brastemp Frost Free" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar pedido" }));
    await vi.waitFor(() => expect(fetchFalso).toHaveBeenCalledTimes(2));
    const corpo = JSON.parse((fetchFalso.mock.calls[1] as unknown as [string, RequestInit])[1].body as string);
    expect(corpo.mensagens.map((m: { papel: string }) => m.papel)).toEqual(["usuario", "assistente", "usuario"]);
  });
});

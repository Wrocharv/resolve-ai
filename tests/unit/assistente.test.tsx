// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Pergunta } from "@/lib/ai/schema";
import { demandaExemplo } from "./fixtures";

const push = vi.fn();
const publicarSolicitacao = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }));
vi.mock("@/app/solicitacoes/actions", () => ({ publicarSolicitacao: (...a: unknown[]) => publicarSolicitacao(...a) }));

const { Assistente } = await import("@/components/assistente");

const pergunta = (texto: string, extra: Partial<Pergunta> = {}): Pergunta => ({
  texto,
  opcoes: [],
  sobre_local: false,
  ...extra,
});

async function pedirDemanda(perguntas: string[] = []) {
  vi.stubGlobal("fetch", vi.fn(() => respostaJson(200, { demanda: demandaExemplo({ perguntas: perguntas.map((p) => pergunta(p)) }) })));
  render(<Assistente />);
  fireEvent.change(screen.getByLabelText("Descreva o que você precisa"), { target: { value: "Geladeira parou" } });
  fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
  await screen.findByText(/Interpretado pela IA/);
}

const CIDADES_IBGE = [
  [5208707, "Goiânia", "GO"],
  [5218805, "Rio Verde", "GO"],
  [3509502, "Campinas", "SP"],
];

/** Só as chamadas à IA (a tela também pede a ficha anti-robô e a lista de cidades). */
function chamadasIA(f: { mock: { calls: unknown[][] } }) {
  return f.mock.calls.filter((c) => c[0] === "/api/assistente") as unknown as [string, RequestInit][];
}

function respostaJson(status: number, corpo: unknown) {
  return Promise.resolve(new Response(JSON.stringify(corpo), { status, headers: { "content-type": "application/json" } }));
}

describe("<Assistente />", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    push.mockReset();
    publicarSolicitacao.mockReset();
    sessionStorage.clear();
  });

  it("publica o pedido completo e abre a solicitação", async () => {
    publicarSolicitacao.mockResolvedValue({ ok: true, id: "abc" });
    await pedirDemanda([]);
    fireEvent.click(screen.getByRole("button", { name: "Enviar meu pedido" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/solicitacoes/abc"));
    expect(publicarSolicitacao).toHaveBeenCalledWith({
      demanda: demandaExemplo({ perguntas: [] }),
      descricaoOriginal: "Geladeira parou",
    });
  });

  it("guarda o pedido e leva para o login quando não há sessão", async () => {
    publicarSolicitacao.mockResolvedValue({ ok: false, motivo: "login", mensagem: "Entre" });
    await pedirDemanda(["Qual a marca?"]);
    fireEvent.click(screen.getByRole("button", { name: "Pular e enviar meu pedido" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/entrar?destino=/&pedido=1"));
    expect(JSON.parse(sessionStorage.getItem("resolveai:pedido-pendente")!).demanda.resumo).toBe(
      "Conserto de geladeira que parou de gelar",
    );
  });

  it("recupera o pedido guardado ao voltar do login", async () => {
    sessionStorage.setItem(
      "resolveai:pedido-pendente",
      JSON.stringify({ demanda: demandaExemplo({ perguntas: [] }), historico: [{ papel: "usuario", texto: "Oi" }] }),
    );
    render(<Assistente />);
    expect(await screen.findByRole("button", { name: "Enviar meu pedido" })).toBeInTheDocument();
    expect(screen.getByText(/você entrou na sua conta/)).toBeInTheDocument();
  });

  it("pede o WhatsApp quando o cliente ainda não informou e publica com ele", async () => {
    publicarSolicitacao
      .mockResolvedValueOnce({ ok: false, motivo: "whatsapp", mensagem: "Informe seu WhatsApp" })
      .mockResolvedValueOnce({ ok: true, id: "abc" });
    await pedirDemanda([]);
    fireEvent.click(screen.getByRole("button", { name: "Enviar meu pedido" }));
    const campo = await screen.findByLabelText(/Seu WhatsApp/);
    fireEvent.change(campo, { target: { value: "(64) 99999-0001" } });
    fireEvent.click(screen.getByRole("button", { name: "Enviar meu pedido" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/solicitacoes/abc"));
    expect(publicarSolicitacao).toHaveBeenLastCalledWith(expect.objectContaining({ whatsapp: "(64) 99999-0001" }));
  });

  it("mostra o erro da publicação", async () => {
    publicarSolicitacao.mockResolvedValue({ ok: false, motivo: "erro", mensagem: "Não foi possível publicar agora." });
    await pedirDemanda([]);
    fireEvent.click(screen.getByRole("button", { name: "Enviar meu pedido" }));
    expect(await screen.findByText("Não foi possível publicar agora.")).toBeInTheDocument();
    expect(push).not.toHaveBeenCalled();
  });

  it("preenche o campo ao clicar num exemplo", () => {
    render(<Assistente />);
    fireEvent.click(screen.getByRole("button", { name: "Preciso de um eletricista ainda hoje" }));
    expect(screen.getByLabelText("Descreva o que você precisa")).toHaveValue("Preciso de um eletricista ainda hoje");
  });

  it("não permite enviar pedido vazio", () => {
    render(<Assistente />);
    expect(screen.getByRole("button", { name: "Continuar" })).toBeDisabled();
  });

  it("mostra a demanda e as perguntas devolvidas pela IA", async () => {
    const fetchFalso = vi.fn(() => respostaJson(200, { demanda: demandaExemplo() }));
    vi.stubGlobal("fetch", fetchFalso);
    render(<Assistente />);
    fireEvent.change(screen.getByLabelText("Descreva o que você precisa"), {
      target: { value: "Minha geladeira parou" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    expect(await screen.findByRole("heading", { name: "Conserto de geladeira que parou de gelar" })).toBeInTheDocument();
    expect(screen.getByText("Qual a marca e o modelo da geladeira?")).toBeInTheDocument();
    expect(screen.getByText(/Interpretado pela IA/)).toBeInTheDocument();
    const corpo = JSON.parse(chamadasIA(fetchFalso)[0][1].body as string);
    expect(corpo).toMatchObject({ mensagens: [{ papel: "usuario", texto: "Minha geladeira parou" }], imagens: [], site: "" });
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
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("ainda não está configurado");
    expect(screen.queryByText(/Interpretado pela IA/)).not.toBeInTheDocument();
  });

  it("envia o histórico na segunda rodada", async () => {
    const fetchFalso = vi.fn(() => respostaJson(200, { demanda: demandaExemplo() }));
    vi.stubGlobal("fetch", fetchFalso);
    render(<Assistente />);
    const campo = screen.getByLabelText("Descreva o que você precisa");
    fireEvent.change(campo, { target: { value: "Geladeira parou" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    await screen.findByText(/Interpretado pela IA/);
    fireEvent.change(campo, { target: { value: "Brastemp Frost Free" } });
    fireEvent.click(screen.getByRole("button", { name: "Acrescentar ao pedido" }));
    await vi.waitFor(() => expect(chamadasIA(fetchFalso)).toHaveLength(2));
    const corpo = JSON.parse(chamadasIA(fetchFalso)[1][1].body as string);
    expect(corpo.mensagens.map((m: { papel: string }) => m.papel)).toEqual(["usuario", "assistente", "usuario"]);
  });

  it("dá um campo de resposta para cada pergunta, com opções para tocar", async () => {
    const fetchFalso = vi.fn((url: string) =>
      url === "/api/cidades"
        ? respostaJson(200, CIDADES_IBGE)
        : respostaJson(200, {
            demanda: demandaExemplo({
              localizacao: null,
              perguntas: [
                pergunta("Em qual cidade e bairro é o pedido?", { sobre_local: true }),
                pergunta("Que tipo de cadeira?", { opcoes: ["Plástico", "Madeira"] }),
                pergunta("Tem um modelo de referência?"),
              ],
            }),
          }),
    );
    vi.stubGlobal("fetch", fetchFalso);
    render(<Assistente />);
    fireEvent.change(screen.getByLabelText("Descreva o que você precisa"), { target: { value: "Preciso de cadeiras" } });
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));

    // Primeiro a cidade, depois o bairro (que só abre com uma cidade válida).
    const cidade = await screen.findByLabelText("1. Cidade");
    const bairro = screen.getByLabelText(/2\. Bairro/);
    expect(bairro).toBeDisabled();
    expect(screen.getByLabelText("Que tipo de cadeira?")).toBeInTheDocument();
    expect(screen.getByLabelText("Tem um modelo de referência?")).toBeInTheDocument();
    // Sem resposta, só dá para pular e enviar; responder fica desligado.
    expect(screen.getByRole("button", { name: "Responder e continuar" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Pular e enviar meu pedido" })).toBeEnabled();

    await vi.waitFor(() => expect(fetchFalso).toHaveBeenCalledWith("/api/cidades"));
    // Cidade que não existe no IBGE: avisa e não deixa responder.
    fireEvent.change(cidade, { target: { value: "Cidade Inventada" } });
    fireEvent.blur(cidade);
    expect(await screen.findByText(/Não achamos "Cidade Inventada"/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Madeira" }));
    expect(screen.getByRole("button", { name: "Responder e continuar" })).toBeDisabled();

    fireEvent.change(cidade, { target: { value: "goiania" } });
    expect(bairro).toBeEnabled();
    fireEvent.change(bairro, { target: { value: "Centro" } });
    expect(screen.getByLabelText("Que tipo de cadeira?")).toHaveValue("Madeira");
    fireEvent.click(screen.getByRole("button", { name: "Responder e continuar" }));

    await vi.waitFor(() => expect(fetchFalso.mock.calls.filter((c) => c[0] === "/api/assistente")).toHaveLength(2));
    const chamadas = fetchFalso.mock.calls.filter((c) => c[0] === "/api/assistente") as unknown as [string, RequestInit][];
    const corpo = JSON.parse(chamadas[1][1].body as string);
    expect(corpo.mensagens.at(-1)).toEqual({
      papel: "usuario",
      texto: "Em qual cidade e bairro é o pedido? Resposta: Centro, Goiânia - GO\nQue tipo de cadeira? Resposta: Madeira",
    });
  });

  it("recupera pedido guardado com perguntas no formato antigo", async () => {
    sessionStorage.setItem(
      "resolveai:pedido-pendente",
      JSON.stringify({
        demanda: { ...demandaExemplo(), perguntas: ["Qual a marca?"] },
        historico: [{ papel: "usuario", texto: "Oi" }],
      }),
    );
    render(<Assistente />);
    expect(await screen.findByLabelText("Qual a marca?")).toBeInTheDocument();
  });
});

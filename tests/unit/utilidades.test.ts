import { describe, expect, it } from "vitest";
import { camposDaDemanda, textoDoAssistente } from "@/lib/demanda-format";
import { criarLimitador } from "@/lib/rate-limit";
import { demandaExemplo } from "./fixtures";

describe("camposDaDemanda", () => {
  it("mostra só os campos informados", () => {
    const rotulos = camposDaDemanda(demandaExemplo()).map((c) => c.rotulo);
    expect(rotulos).toEqual(["Tipo", "Categoria", "Urgência", "Local", "Atendimento"]);
  });

  it("formata quantidade e orçamento em reais", () => {
    const campos = camposDaDemanda(
      demandaExemplo({
        quantidade: { valor: 300, unidade: "cadeiras" },
        orcamento: { minimo: null, maximo: 15000 },
      }),
    );
    expect(campos.find((c) => c.rotulo === "Quantidade")?.valor).toBe("300 cadeiras");
    expect(campos.find((c) => c.rotulo === "Orçamento")?.valor).toMatch(/^Até R\$\s15\.000,00$/);
  });

  it("monta o texto do assistente com as perguntas", () => {
    expect(textoDoAssistente(demandaExemplo())).toContain("Perguntas: Qual a marca");
  });
});

describe("criarLimitador", () => {
  it("bloqueia acima do limite e libera depois da janela", () => {
    const verificar = criarLimitador({ limite: 2, janelaMs: 1000 });
    expect(verificar("a", 0).permitido).toBe(true);
    expect(verificar("a", 10).permitido).toBe(true);
    const bloqueado = verificar("a", 20);
    expect(bloqueado.permitido).toBe(false);
    expect(verificar("b", 20).permitido).toBe(true);
    expect(verificar("a", 1001).permitido).toBe(true);
  });
});

describe("montarRespostas", () => {
  it("junta só as respostas preenchidas e completa o bairro com Rio Verde", async () => {
    const { montarRespostas } = await import("@/lib/demanda-format");
    const perguntas = [
      { texto: "Bairro?", opcoes: [], sobre_local: true },
      { texto: "Marca?", opcoes: [], sobre_local: false },
      { texto: "Prazo?", opcoes: ["Hoje"], sobre_local: false },
    ];
    expect(montarRespostas(perguntas, ["Vila Maria", "", "Hoje"])).toBe(
      "Bairro? Resposta: Vila Maria, Rio Verde - GO\nPrazo? Resposta: Hoje",
    );
    expect(montarRespostas(perguntas, ["Centro, Jataí", "", ""])).toBe("Bairro? Resposta: Centro, Jataí");
  });
});

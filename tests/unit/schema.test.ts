import { describe, expect, it } from "vitest";
import { demandaSchema, pedidoAssistenteSchema } from "@/lib/ai/schema";
import { demandaExemplo, PNG_1PX } from "./fixtures";

describe("demandaSchema", () => {
  it("aceita uma demanda bem formada", () => {
    expect(demandaSchema.parse(demandaExemplo())).toMatchObject({ categoria: "Refrigeração" });
  });

  it("recusa mais de 3 perguntas", () => {
    const r = demandaSchema.safeParse(demandaExemplo({ perguntas: ["a", "b", "c", "d"].map((texto) => ({ texto, opcoes: [], sobre_local: false })) }));
    expect(r.success).toBe(false);
  });

  it("recusa urgência fora da lista", () => {
    const r = demandaSchema.safeParse({ ...demandaExemplo(), urgencia: "ontem" });
    expect(r.success).toBe(false);
  });
});

describe("pedidoAssistenteSchema", () => {
  it("aceita texto com uma imagem PNG", () => {
    const r = pedidoAssistenteSchema.parse({
      mensagens: [{ papel: "usuario", texto: "Minha geladeira parou" }],
      imagens: [{ tipo: "image/png", dados: PNG_1PX }],
    });
    expect(r.imagens).toHaveLength(1);
  });

  it("usa lista vazia quando não há imagens", () => {
    const r = pedidoAssistenteSchema.parse({ mensagens: [{ papel: "usuario", texto: "Oi" }] });
    expect(r.imagens).toEqual([]);
  });

  it("recusa mensagem vazia ou só com espaços", () => {
    expect(pedidoAssistenteSchema.safeParse({ mensagens: [{ papel: "usuario", texto: "   " }] }).success).toBe(false);
  });

  it("recusa tipo de arquivo não permitido", () => {
    const r = pedidoAssistenteSchema.safeParse({
      mensagens: [{ papel: "usuario", texto: "Veja" }],
      imagens: [{ tipo: "image/svg+xml", dados: PNG_1PX }],
    });
    expect(r.success).toBe(false);
  });

  it("recusa conteúdo que não é base64", () => {
    const r = pedidoAssistenteSchema.safeParse({
      mensagens: [{ papel: "usuario", texto: "Veja" }],
      imagens: [{ tipo: "image/png", dados: "<script>alert(1)</script>" }],
    });
    expect(r.success).toBe(false);
  });

  it("recusa imagem maior que 5 MB", () => {
    const grande = "A".repeat(Math.ceil((5 * 1024 * 1024 * 4) / 3) + 8);
    const r = pedidoAssistenteSchema.safeParse({
      mensagens: [{ papel: "usuario", texto: "Veja" }],
      imagens: [{ tipo: "image/png", dados: grande }],
    });
    expect(r.success).toBe(false);
  });

  it("recusa mais de 3 imagens", () => {
    const img = { tipo: "image/png", dados: PNG_1PX };
    const r = pedidoAssistenteSchema.safeParse({
      mensagens: [{ papel: "usuario", texto: "Veja" }],
      imagens: [img, img, img, img],
    });
    expect(r.success).toBe(false);
  });
});

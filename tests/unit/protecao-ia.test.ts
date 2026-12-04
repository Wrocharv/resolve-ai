import { describe, expect, it, vi } from "vitest";
import { conferirFicha, emitirFicha, inicioDoDia, podeUsarIA, registrarUso, resumoIp } from "@/lib/ai/protecao";

const env = { IA_SEGREDO: "s", IA_LIMITE_IP_DIA: "3", IA_LIMITE_CONTA_DIA: "5", IA_LIMITE_DIARIO: "10" } as unknown as NodeJS.ProcessEnv;
const agora = () => new Date("2026-12-04T15:00:00Z");

/** Cliente falso: devolve contagens conforme o filtro (global = prefixo, pessoal = finalidade ou user_id). */
function cliente({ global = 0, pessoal = 0, falha = false } = {}) {
  const inseridos: unknown[] = [];
  const consulta = () => {
    const filtros: Record<string, string> = {};
    const q = {
      gte: () => q,
      eq: (c: string, v: string) => ((filtros[c] = v), q),
      like: (c: string, v: string) => ((filtros[`like:${c}`] = v), q),
      then: (r: (x: unknown) => void) =>
        r(
          falha
            ? { count: null, error: { message: "fora do ar" } }
            : { count: filtros.finalidade || filtros.user_id ? pessoal : global, error: null },
        ),
    };
    return q;
  };
  return {
    inseridos,
    criar: () =>
      ({
        from: () => ({
          select: consulta,
          insert: async (l: unknown) => (inseridos.push(l), { error: null }),
        }),
      }) as never,
  };
}

describe("ficha anti-robô", () => {
  it("vale depois de 2 s e até 6 h; assinatura falsa não passa", () => {
    const t = 1_000_000;
    const f = emitirFicha(t, env);
    expect(conferirFicha(f, t + 500, env)).toEqual({ ok: false, motivo: "cedo" });
    expect(conferirFicha(f, t + 3_000, env)).toEqual({ ok: true });
    expect(conferirFicha(f, t + 7 * 3600_000, env)).toEqual({ ok: false, motivo: "vencida" });
    expect(conferirFicha(`${t}.falsa`, t + 3_000, env)).toEqual({ ok: false, motivo: "invalida" });
    expect(conferirFicha(f, t + 3_000, { IA_SEGREDO: "outro" } as never)).toEqual({ ok: false, motivo: "invalida" });
    expect(conferirFicha(undefined)).toEqual({ ok: false, motivo: "ausente" });
  });
});

describe("limites de uso da IA", () => {
  it("o dia começa à meia-noite de Brasília", () => {
    expect(inicioDoDia(new Date("2026-12-04T02:00:00Z")).toISOString()).toBe("2026-12-03T03:00:00.000Z");
    expect(inicioDoDia(new Date("2026-12-04T15:00:00Z")).toISOString()).toBe("2026-12-04T03:00:00.000Z");
  });

  it("IP guardado só como resumo", () => {
    expect(resumoIp("200.1.2.3", env)).toMatch(/^[0-9a-f]{16}$/);
    expect(resumoIp("200.1.2.3", env)).not.toContain("200");
  });

  it("deixa passar abaixo dos limites", async () => {
    const c = cliente({ global: 2, pessoal: 1 });
    expect(await podeUsarIA({ usuarioId: null, ip: "1.1.1.1" }, { criarClienteServico: c.criar, agora, env })).toEqual({ ok: true });
  });

  it("sem login, passou do limite do IP: pede para entrar na conta", async () => {
    const c = cliente({ global: 2, pessoal: 3 });
    const r = await podeUsarIA({ usuarioId: null, ip: "1.1.1.1" }, { criarClienteServico: c.criar, agora, env });
    expect(r).toMatchObject({ ok: false, motivo: "limite_ip" });
  });

  it("com login, o limite é maior e por conta", async () => {
    const c = cliente({ global: 2, pessoal: 3 });
    expect(await podeUsarIA({ usuarioId: "u1", ip: "1.1.1.1" }, { criarClienteServico: c.criar, agora, env })).toEqual({ ok: true });
    const cheio = cliente({ global: 2, pessoal: 5 });
    expect(await podeUsarIA({ usuarioId: "u1", ip: "1.1.1.1" }, { criarClienteServico: cheio.criar, agora, env })).toMatchObject({
      motivo: "limite_conta",
    });
  });

  it("teto global do dia pausa o assistente e alerta no log", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const c = cliente({ global: 10, pessoal: 0 });
    const r = await podeUsarIA({ usuarioId: "u1", ip: "1.1.1.1" }, { criarClienteServico: c.criar, agora, env });
    expect(r).toMatchObject({ ok: false, motivo: "limite_global" });
    expect(log.mock.calls[0][0]).toContain("[ALERTA IA]");
    log.mockRestore();
  });

  it("banco fora do ar não derruba o assistente (segue o limite por minuto)", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const c = cliente({ falha: true });
    expect(await podeUsarIA({ usuarioId: null, ip: "1.1.1.1" }, { criarClienteServico: c.criar, agora, env })).toEqual({ ok: true });
    log.mockRestore();
  });

  it("registra o uso com o IP resumido e alerta ao chegar em 80%", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const c = cliente({ global: 8 });
    await registrarUso(
      { usuarioId: null, ip: "1.1.1.1" },
      { provedor: "anthropic", modelo: "m", tokensEntrada: 10, tokensSaida: 5 },
      { criarClienteServico: c.criar, agora, env },
    );
    expect(c.inseridos[0]).toMatchObject({ user_id: null, finalidade: `assistente:ip:${resumoIp("1.1.1.1", env)}`, tokens_entrada: 10 });
    expect(log.mock.calls[0][0]).toContain("8 de 10");
    log.mockRestore();
  });
});

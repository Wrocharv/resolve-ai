import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOtp = vi.fn();
let configurado = true;

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "resolveai.test", "x-forwarded-proto": "https" }),
}));
vi.mock("next/navigation", () => ({ redirect: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => (configurado ? { auth: { signInWithOtp } } : null),
}));

const { entrarComEmail } = await import("@/app/entrar/actions");

function formulario(campos: Record<string, string>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
}

const inicial = { ok: false, mensagem: null };

describe("entrarComEmail", () => {
  beforeEach(() => {
    configurado = true;
    signInWithOtp.mockReset();
    signInWithOtp.mockResolvedValue({ error: null });
  });

  it("envia o link com o destino seguro", async () => {
    const r = await entrarComEmail(inicial, formulario({ email: " Ana@Exemplo.com ", aceite: "on", destino: "/solicitacoes" }));
    expect(r.ok).toBe(true);
    expect(signInWithOtp).toHaveBeenCalledWith({
      email: "ana@exemplo.com",
      options: {
        emailRedirectTo: "https://resolveai.test/auth/confirmar?destino=%2Fsolicitacoes",
        shouldCreateUser: true,
      },
    });
  });

  it("não redireciona para outro site", async () => {
    await entrarComEmail(inicial, formulario({ email: "a@b.com", aceite: "on", destino: "https://golpe.com" }));
    expect(signInWithOtp.mock.calls[0][0].options.emailRedirectTo).toContain("destino=%2F");
    expect(signInWithOtp.mock.calls[0][0].options.emailRedirectTo).not.toContain("golpe");
  });

  it("exige e-mail válido", async () => {
    const r = await entrarComEmail(inicial, formulario({ email: "nao-e-email", aceite: "on" }));
    expect(r.ok).toBe(false);
    expect(signInWithOtp).not.toHaveBeenCalled();
  });

  it("exige aceite dos termos", async () => {
    const r = await entrarComEmail(inicial, formulario({ email: "a@b.com" }));
    expect(r).toMatchObject({ ok: false });
    expect(r.mensagem).toContain("Termos");
  });

  it("avisa quando o login não está configurado", async () => {
    configurado = false;
    const r = await entrarComEmail(inicial, formulario({ email: "a@b.com", aceite: "on" }));
    expect(r.mensagem).toContain("não está configurado");
  });

  it("trata limite de envios", async () => {
    signInWithOtp.mockResolvedValue({ error: { status: 429, message: "rate limit" } });
    const r = await entrarComEmail(inicial, formulario({ email: "a@b.com", aceite: "on" }));
    expect(r.mensagem).toContain("Muitas tentativas");
  });
});

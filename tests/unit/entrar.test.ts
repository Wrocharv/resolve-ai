import { beforeEach, describe, expect, it, vi } from "vitest";

const signInWithOtp = vi.fn();
const verifyOtp = vi.fn();
const redirect = vi.fn();
let configurado = true;

vi.mock("next/headers", () => ({
  headers: async () => new Headers({ host: "resolveai.test", "x-forwarded-proto": "https" }),
}));
vi.mock("next/navigation", () => ({ redirect: (...a: unknown[]) => redirect(...a) }));
vi.mock("@/lib/supabase/consentimento", () => ({ registrarAceiteDosTermos: vi.fn() }));
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => (configurado ? { auth: { signInWithOtp, verifyOtp } } : null),
}));

const { entrarComCodigo, entrarComEmail } = await import("@/app/entrar/actions");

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

describe("entrarComCodigo", () => {
  beforeEach(() => {
    configurado = true;
    verifyOtp.mockReset();
    redirect.mockReset();
  });

  it("entra com o código e vai para o destino seguro", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    await entrarComCodigo({ mensagem: null }, formulario({ email: "Ana@Exemplo.com", codigo: "123 456", destino: "/equipe" }));
    expect(verifyOtp).toHaveBeenCalledWith({ email: "ana@exemplo.com", token: "123456", type: "email" });
    expect(redirect).toHaveBeenCalledWith("/equipe");
  });

  it("não redireciona para outro site", async () => {
    verifyOtp.mockResolvedValue({ error: null });
    await entrarComCodigo({ mensagem: null }, formulario({ email: "a@b.com", codigo: "123456", destino: "https://golpe.com" }));
    expect(redirect).toHaveBeenCalledWith("/");
  });

  it("recusa código mal digitado sem chamar o Supabase", async () => {
    const r = await entrarComCodigo({ mensagem: null }, formulario({ email: "a@b.com", codigo: "12a" }));
    expect(r.mensagem).toMatch(/código/);
    expect(verifyOtp).not.toHaveBeenCalled();
  });

  it("avisa quando o código está errado ou vencido", async () => {
    verifyOtp.mockResolvedValue({ error: { status: 403, code: "otp_expired", message: "Token has expired" } });
    const r = await entrarComCodigo({ mensagem: null }, formulario({ email: "a@b.com", codigo: "123456" }));
    expect(r.mensagem).toMatch(/incorreto ou vencido/);
    expect(redirect).not.toHaveBeenCalled();
  });
});

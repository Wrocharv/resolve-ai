// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

/** "Apagar pedido" na tela do pedido (/solicitacoes/<id>): só administrador vê e só administrador consegue. */

const id = "00000000-0000-4000-8000-000000000009";
let papel: string | null = null;
let logado = true;
const updates: unknown[] = [];
const auditoria: unknown[] = [];
const servicoCriado = vi.fn();

function consulta(tabela: string) {
  const q: Record<string, unknown> = {};
  const fim = () => {
    if (tabela === "requests") return { data: { id, status: "publicada", detalhes: {} }, error: null };
    return { data: null, count: 0, error: null };
  };
  for (const m of ["select", "eq", "insert"]) {
    q[m] = (...a: unknown[]) => {
      if (m === "insert") auditoria.push(a[0]);
      return q;
    };
  }
  q.update = (v: unknown) => {
    updates.push(v);
    const r: Record<string, unknown> = {};
    r.eq = () => r;
    r.select = async () => ({ data: [{ id }], error: null });
    return r;
  };
  q.maybeSingle = async () => fim();
  q.then = (ok: (v: unknown) => unknown) => Promise.resolve(fim()).then(ok);
  return q;
}

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/lib/equipe/dados", () => ({ papelNaEquipe: async () => papel }));
vi.mock("@/lib/supabase/server", () => ({
  criarClienteServidor: async () => ({
    auth: { getClaims: async () => ({ data: logado ? { claims: { sub: "u-1" } } : null }) },
  }),
}));
vi.mock("@/lib/supabase/servico", () => ({
  criarClienteServico: () => {
    servicoCriado();
    return { from: consulta };
  },
}));

const { apagarPedido, restaurarPedido } = await import("@/app/equipe/pedidos/actions");
const { AcoesPedido } = await import("@/app/equipe/pedidos/acoes-pedido");
const { AdminPedido } = await import("@/app/solicitacoes/[id]/admin-pedido");

afterEach(() => {
  cleanup();
  papel = null;
  logado = true;
  updates.length = 0;
  auditoria.length = 0;
  servicoCriado.mockClear();
});

describe("servidor recusa quem não é administrador", () => {
  for (const [quem, p] of [
    ["cliente ou parceiro (fora da equipe)", null],
    ["moderador", "moderador"],
  ] as const) {
    it(`${quem} não apaga nem restaura, e a chave do banco nem é aberta`, async () => {
      papel = p;
      expect(await apagarPedido({ pedidoId: id, motivo: "x" })).toEqual({
        ok: false,
        mensagem: "Só administradores podem apagar pedidos.",
      });
      expect((await restaurarPedido({ pedidoId: id })).ok).toBe(false);
      expect(servicoCriado).not.toHaveBeenCalled();
      expect(updates).toHaveLength(0);
    });
  }

  it("sem login também é recusado", async () => {
    logado = false;
    expect((await apagarPedido({ pedidoId: id })).ok).toBe(false);
    expect(servicoCriado).not.toHaveBeenCalled();
  });

  it("administrador apaga (lógico: vira cancelada com marca) e fica na auditoria", async () => {
    papel = "admin";
    expect(await apagarPedido({ pedidoId: id, motivo: "teste" })).toEqual({ ok: true });
    expect(updates).toHaveLength(1);
    const u = updates[0] as { status: string; detalhes: { arquivo: { motivo: string; status_anterior: string } } };
    expect(u.status).toBe("cancelada");
    expect(u.detalhes.arquivo).toMatchObject({ motivo: "teste", status_anterior: "publicada", por: "u-1" });
    expect(auditoria[0]).toMatchObject({ acao: "apagar_pedido", entidade_id: id });
  });
});

describe("caixa Administração na tela do pedido", () => {
  it("só tem Apagar (sem resolver/reabrir, que ficam no painel)", () => {
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="aberto" admin bloqueioApagar={null} somenteApagar />);
    expect(screen.getByRole("button", { name: "Apagar pedido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /resolvido/ })).not.toBeInTheDocument();
  });

  it("pedido apagado mostra Restaurar", () => {
    render(<AcoesPedido pedidoId={id} resumo="Tinta" situacao="apagado" admin bloqueioApagar={null} somenteApagar />);
    expect(screen.getByRole("button", { name: "Restaurar pedido" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apagar pedido" })).not.toBeInTheDocument();
  });

  it("com taxa de contato não oferece apagar e explica", async () => {
    const contar = (n: number) => {
      const q: Record<string, unknown> = {};
      q.select = () => q;
      q.eq = () => q;
      q.then = (ok: (v: unknown) => unknown) => Promise.resolve({ count: n, error: null }).then(ok);
      return q;
    };
    const supabase = { from: (t: string) => contar(t === "contact_fees" ? 1 : 0) };
    const ui = await AdminPedido({
      supabase: supabase as never,
      pedido: { id, resumo: "Tinta", status: "publicada", detalhes: {} },
    });
    render(ui);
    expect(screen.getByText("Administração")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Apagar pedido" })).not.toBeInTheDocument();
    expect(screen.getByText(/taxa de contato/)).toBeInTheDocument();
  });
});

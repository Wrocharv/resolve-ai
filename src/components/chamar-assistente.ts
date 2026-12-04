/**
 * Chamada ao assistente de IA com a proteção anti-robô:
 * pega a ficha assinada ao abrir a tela, respeita o tempo mínimo e manda o campo isca.
 */

const TEMPO_MINIMO_MS = 2_100;
let fichaAtual: { valor: string; pegaEm: number } | null = null;
let pedindo: Promise<void> | null = null;

export const ID_CAMPO_ISCA = "ra-site";

async function pegarFicha() {
  if (!pedindo) {
    pedindo = fetch("/api/assistente/ficha", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((c: { ficha?: string } | null) => {
        fichaAtual = c?.ficha ? { valor: c.ficha, pegaEm: Date.now() } : null;
      })
      .catch(() => {
        fichaAtual = null;
      })
      .finally(() => {
        pedindo = null;
      });
  }
  return pedindo;
}

/** Chamar quando a tela abre: a ficha já fica pronta antes de o cliente terminar de escrever. */
export function prepararFicha() {
  if (!fichaAtual) void pegarFicha();
}

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

function campoIsca() {
  const el = typeof document !== "undefined" ? (document.getElementById(ID_CAMPO_ISCA) as HTMLInputElement | null) : null;
  return el?.value ?? "";
}

export type RespostaAssistente = { ok: boolean; status: number; corpo: { demanda?: unknown; erro?: { codigo?: string; mensagem?: string } } | null };

export async function chamarAssistente(dados: { mensagens: unknown[]; imagens: unknown[] }, tentativa = 0): Promise<RespostaAssistente> {
  if (!fichaAtual) await pegarFicha();
  const idade = fichaAtual ? Date.now() - fichaAtual.pegaEm : 0;
  if (fichaAtual && idade < TEMPO_MINIMO_MS) await esperar(TEMPO_MINIMO_MS - idade);

  const resp = await fetch("/api/assistente", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ ...dados, ficha: fichaAtual?.valor, site: campoIsca() }),
  });
  const corpo = await resp.json().catch(() => null);
  const codigo = corpo?.erro?.codigo;
  if (tentativa === 0 && (codigo === "ficha" || codigo === "muito_rapido")) {
    if (codigo === "ficha") {
      fichaAtual = null;
      await pegarFicha();
    } else {
      await esperar(2_200);
    }
    return chamarAssistente(dados, 1);
  }
  return { ok: resp.ok, status: resp.status, corpo };
}

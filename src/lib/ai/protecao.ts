import "server-only";
import { createHash, createHmac, timingSafeEqual } from "node:crypto";
import { criarClienteServico } from "@/lib/supabase/servico";
import type { Demanda } from "./schema";

/**
 * Trava do assistente de IA contra abuso e gasto, sem custo extra:
 * - ficha assinada com tempo mínimo (robô que dispara na hora é barrado) + campo isca;
 * - limite por dia por IP (sem login) e por conta (com login), contado no banco (vale para todos os servidores);
 * - teto diário global com alerta no log e no painel da equipe;
 * - cache de respostas iguais (não gasta IA duas vezes com o mesmo pedido).
 * Os contadores usam a tabela ai_usage, que já existe. Nada muda no banco.
 */

const num = (v: string | undefined, padrao: number) => (v && Number.isFinite(Number(v)) && Number(v) > 0 ? Number(v) : padrao);

export function limitesIA(env: NodeJS.ProcessEnv = process.env) {
  return {
    porIpDia: num(env.IA_LIMITE_IP_DIA, 15),
    porContaDia: num(env.IA_LIMITE_CONTA_DIA, 40),
    globalDia: num(env.IA_LIMITE_DIARIO, 300),
    alertaPercentual: 80,
  };
}

export const FINALIDADE = "assistente";
export const TEMPO_MINIMO_MS = 2_000;
const VALIDADE_FICHA_MS = 6 * 60 * 60 * 1000;

function segredo(env: NodeJS.ProcessEnv = process.env) {
  // Segredo do servidor só para assinar; nunca sai daqui.
  return env.IA_SEGREDO || env.SUPABASE_SERVICE_ROLE_KEY || "dev-local";
}

/** IP guardado só como resumo (hash), nunca o número. */
export function resumoIp(ip: string, env: NodeJS.ProcessEnv = process.env) {
  return createHmac("sha256", `ip:${segredo(env)}`).update(ip).digest("hex").slice(0, 16);
}

/** Ficha "carimbada" com a hora em que a tela abriu. */
export function emitirFicha(agora = Date.now(), env: NodeJS.ProcessEnv = process.env) {
  const t = String(agora);
  const assinatura = createHmac("sha256", segredo(env)).update(t).digest("base64url").slice(0, 32);
  return `${t}.${assinatura}`;
}

export type ResultadoFicha = { ok: true } | { ok: false; motivo: "ausente" | "invalida" | "cedo" | "vencida" };

export function conferirFicha(ficha: unknown, agora = Date.now(), env: NodeJS.ProcessEnv = process.env): ResultadoFicha {
  if (typeof ficha !== "string" || !ficha.includes(".")) return { ok: false, motivo: "ausente" };
  const [t, assinatura] = ficha.split(".", 2);
  const esperada = createHmac("sha256", segredo(env)).update(t).digest("base64url").slice(0, 32);
  const a = Buffer.from(assinatura ?? "");
  const b = Buffer.from(esperada);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return { ok: false, motivo: "invalida" };
  const idade = agora - Number(t);
  if (!Number.isFinite(idade) || idade < TEMPO_MINIMO_MS) return { ok: false, motivo: "cedo" };
  if (idade > VALIDADE_FICHA_MS) return { ok: false, motivo: "vencida" };
  return { ok: true };
}

/** Meia-noite de hoje no horário de Brasília (UTC-3, sem horário de verão). */
export function inicioDoDia(agora = new Date()) {
  const brt = new Date(agora.getTime() - 3 * 3600_000);
  brt.setUTCHours(0, 0, 0, 0);
  return new Date(brt.getTime() + 3 * 3600_000);
}

// ---------------------------------------------------------------------------
// Cache de respostas (por servidor, 1 hora, até 300 pedidos)
// ---------------------------------------------------------------------------
const CACHE_TTL_MS = 60 * 60 * 1000;
const CACHE_MAX = 300;
const cache = new Map<string, { demanda: Demanda; em: number }>();

export function chaveCache(corpo: unknown) {
  return createHash("sha256").update(JSON.stringify(corpo)).digest("hex");
}

export function lerCache(chave: string, agora = Date.now()) {
  const item = cache.get(chave);
  if (!item) return null;
  if (agora - item.em > CACHE_TTL_MS) {
    cache.delete(chave);
    return null;
  }
  return item.demanda;
}

export function gravarCache(chave: string, demanda: Demanda, agora = Date.now()) {
  if (cache.size >= CACHE_MAX) cache.delete(cache.keys().next().value as string);
  cache.set(chave, { demanda, em: agora });
}

// ---------------------------------------------------------------------------
// Contadores no banco (tabela ai_usage)
// ---------------------------------------------------------------------------
export type Quem = { usuarioId: string | null; ip: string };

function finalidadeDe(quem: Quem, env?: NodeJS.ProcessEnv) {
  return quem.usuarioId ? `${FINALIDADE}:conta` : `${FINALIDADE}:ip:${resumoIp(quem.ip, env)}`;
}

export type Decisao =
  | { ok: true }
  | { ok: false; motivo: "limite_ip" | "limite_conta" | "limite_global"; mensagem: string };

type ClienteServico = NonNullable<ReturnType<typeof criarClienteServico>>;

async function contar(supabase: ClienteServico, filtro: { finalidade?: string; prefixo?: string; usuarioId?: string }, desde: Date) {
  let q = supabase.from("ai_usage").select("id", { count: "exact", head: true }).gte("created_at", desde.toISOString());
  if (filtro.finalidade) q = q.eq("finalidade", filtro.finalidade);
  if (filtro.prefixo) q = q.like("finalidade", `${filtro.prefixo}%`);
  if (filtro.usuarioId) q = q.eq("user_id", filtro.usuarioId);
  const { count, error } = await q;
  if (error) throw new Error(error.message);
  return count ?? 0;
}

/**
 * Decide se esta pessoa ainda pode usar a IA hoje.
 * Se o banco falhar, deixa passar (o limite por minuto em memória continua valendo) e registra no log.
 */
export async function podeUsarIA(quem: Quem, deps = { criarClienteServico, agora: () => new Date(), env: process.env }): Promise<Decisao> {
  const supabase = deps.criarClienteServico();
  if (!supabase) return { ok: true };
  const lim = limitesIA(deps.env);
  const hoje = inicioDoDia(deps.agora());
  const dia = new Date(deps.agora().getTime() - 24 * 3600_000);
  try {
    const [global, pessoal] = await Promise.all([
      contar(supabase, { prefixo: FINALIDADE }, hoje),
      quem.usuarioId
        ? contar(supabase, { usuarioId: quem.usuarioId, prefixo: FINALIDADE }, dia)
        : contar(supabase, { finalidade: finalidadeDe(quem, deps.env) }, dia),
    ]);
    if (global >= lim.globalDia) {
      console.error(`[ALERTA IA] teto diário atingido: ${global} de ${lim.globalDia} chamadas hoje. Assistente pausado até a meia-noite.`);
      return {
        ok: false,
        motivo: "limite_global",
        mensagem: "O assistente atingiu o limite de hoje. Tente de novo amanhã ou fale com a nossa equipe.",
      };
    }
    if (quem.usuarioId && pessoal >= lim.porContaDia) {
      return { ok: false, motivo: "limite_conta", mensagem: "Você usou o assistente muitas vezes hoje. Tente de novo amanhã." };
    }
    if (!quem.usuarioId && pessoal >= lim.porIpDia) {
      return {
        ok: false,
        motivo: "limite_ip",
        mensagem: "Para continuar usando o assistente hoje, entre na sua conta (é grátis).",
      };
    }
    return { ok: true };
  } catch (erro) {
    console.error("[assistente] contador indisponível, seguindo só com o limite por minuto", erro);
    return { ok: true };
  }
}

/** Grava o uso (para os limites e para a equipe ver o gasto). Alerta ao passar de 80% do teto. */
export async function registrarUso(
  quem: Quem,
  uso: { provedor: string; modelo: string; tokensEntrada: number; tokensSaida: number },
  deps = { criarClienteServico, agora: () => new Date(), env: process.env },
) {
  const supabase = deps.criarClienteServico();
  if (!supabase) return;
  try {
    const { error } = await supabase.from("ai_usage").insert({
      user_id: quem.usuarioId,
      provedor: uso.provedor,
      modelo: uso.modelo,
      finalidade: finalidadeDe(quem, deps.env),
      tokens_entrada: uso.tokensEntrada,
      tokens_saida: uso.tokensSaida,
    });
    if (error) throw new Error(error.message);
    const lim = limitesIA(deps.env);
    const total = await contar(supabase, { prefixo: FINALIDADE }, inicioDoDia(deps.agora()));
    const alerta = Math.ceil((lim.globalDia * lim.alertaPercentual) / 100);
    if (total === alerta || total === lim.globalDia) {
      console.error(`[ALERTA IA] ${total} de ${lim.globalDia} chamadas de IA hoje (${Math.round((total / lim.globalDia) * 100)}%).`);
    }
  } catch (erro) {
    console.error("[assistente] falha ao registrar uso da IA", erro);
  }
}

/** Uso de hoje para o painel da equipe. */
export async function usoDeHoje(deps = { criarClienteServico, agora: () => new Date(), env: process.env }) {
  const supabase = deps.criarClienteServico();
  if (!supabase) return null;
  const lim = limitesIA(deps.env);
  const total = await contar(supabase, { prefixo: FINALIDADE }, inicioDoDia(deps.agora()));
  return { total, limite: lim.globalDia, alerta: total >= Math.ceil((lim.globalDia * lim.alertaPercentual) / 100) };
}

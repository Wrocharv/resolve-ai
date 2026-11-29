"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { loginGoogleAtivo } from "@/lib/supabase/config";
import { registrarAceiteDosTermos } from "@/lib/supabase/consentimento";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoEntrar = { ok: boolean; mensagem: string | null; email?: string; destino?: string };

async function origem() {
  const h = await headers();
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL;
  const host = h.get("x-forwarded-host") ?? h.get("host");
  const protocolo = h.get("x-forwarded-proto") ?? "https";
  return `${protocolo}://${host}`;
}

const emailSchema = z.email("Digite um e-mail válido.");

export async function entrarComEmail(_anterior: EstadoEntrar, formulario: FormData): Promise<EstadoEntrar> {
  const email = emailSchema.safeParse(String(formulario.get("email") ?? "").trim().toLowerCase());
  if (!email.success) return { ok: false, mensagem: email.error.issues[0]?.message ?? "E-mail inválido." };
  if (formulario.get("aceite") !== "on") {
    return { ok: false, mensagem: "Para continuar, aceite os Termos de Uso e a Política de Privacidade." };
  }

  const supabase = await criarClienteServidor();
  if (!supabase) return { ok: false, mensagem: "O login ainda não está configurado neste ambiente." };

  const destino = caminhoSeguro(String(formulario.get("destino") ?? "/"));
  const { error } = await supabase.auth.signInWithOtp({
    email: email.data,
    options: {
      emailRedirectTo: `${await origem()}/auth/confirmar?destino=${encodeURIComponent(destino)}`,
      shouldCreateUser: true,
    },
  });

  if (error) {
    if (error.status === 429) return { ok: false, mensagem: "Muitas tentativas. Aguarde um minuto e tente de novo." };
    console.error("[entrar] falha ao enviar link", error.message);
    return { ok: false, mensagem: "Não foi possível enviar o link agora. Tente de novo em instantes." };
  }
  return {
    ok: true,
    mensagem: `Enviamos um e-mail para ${email.data}. Digite aqui o código que veio nele, ou clique no link do e-mail neste aparelho.`,
    email: email.data,
    destino,
  };
}

export type EstadoCodigo = { mensagem: string | null };

// O link do e-mail pode ser "gasto" por antivírus de e-mail (Hotmail/Outlook abrem os links para conferir).
// O código digitado não sofre com isso.
const codigoSchema = z.object({
  email: z.email(),
  codigo: z
    .string()
    .transform((v) => v.replace(/\D/g, ""))
    .pipe(z.string().regex(/^\d{6,10}$/, "Digite o código de números que veio no e-mail.")),
});

export async function entrarComCodigo(_anterior: EstadoCodigo, formulario: FormData): Promise<EstadoCodigo> {
  const dados = codigoSchema.safeParse({
    email: String(formulario.get("email") ?? "").trim().toLowerCase(),
    codigo: String(formulario.get("codigo") ?? ""),
  });
  if (!dados.success) return { mensagem: dados.error.issues[0]?.message ?? "Código inválido." };

  const supabase = await criarClienteServidor();
  if (!supabase) return { mensagem: "O login ainda não está configurado neste ambiente." };

  const { error } = await supabase.auth.verifyOtp({ email: dados.data.email, token: dados.data.codigo, type: "email" });
  if (error) {
    if (error.status === 429) return { mensagem: "Muitas tentativas. Aguarde um minuto e tente de novo." };
    console.error("[entrar] código recusado", error.code ?? error.message);
    return { mensagem: "Código incorreto ou vencido. Confira o último e-mail ou peça um novo." };
  }

  await registrarAceiteDosTermos(supabase);
  redirect(caminhoSeguro(String(formulario.get("destino") ?? "/")));
}

export async function entrarComGoogle(formulario: FormData) {
  const supabase = await criarClienteServidor();
  if (!supabase || !loginGoogleAtivo) redirect("/entrar?erro=google");

  const destino = caminhoSeguro(String(formulario.get("destino") ?? "/"));
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo: `${await origem()}/auth/confirmar?destino=${encodeURIComponent(destino)}` },
  });
  if (error || !data.url) redirect("/entrar?erro=google");
  redirect(data.url);
}

export async function sair() {
  const supabase = await criarClienteServidor();
  await supabase?.auth.signOut();
  redirect("/");
}

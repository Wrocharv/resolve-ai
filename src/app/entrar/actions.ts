"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { caminhoSeguro } from "@/lib/caminho-seguro";
import { loginGoogleAtivo } from "@/lib/supabase/config";
import { criarClienteServidor } from "@/lib/supabase/server";

export type EstadoEntrar = { ok: boolean; mensagem: string | null };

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
  return { ok: true, mensagem: `Enviamos um link de acesso para ${email.data}. Abra o e-mail neste aparelho.` };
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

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
  // Quem entrou pelo código (primeira vez ou esqueceu a senha) já cria a senha, para não precisar do e-mail de novo.
  const destino = caminhoSeguro(String(formulario.get("destino") ?? "/"));
  redirect(`/criar-senha?destino=${encodeURIComponent(destino)}`);
}

export type EstadoSenha = { mensagem: string | null; email?: string };

const entrarSenhaSchema = z.object({
  email: z.email("Digite um e-mail válido."),
  senha: z.string().min(1, "Digite sua senha."),
});

export async function entrarComSenha(_anterior: EstadoSenha, formulario: FormData): Promise<EstadoSenha> {
  const dados = entrarSenhaSchema.safeParse({
    email: String(formulario.get("email") ?? "").trim().toLowerCase(),
    senha: String(formulario.get("senha") ?? ""),
  });
  const email = String(formulario.get("email") ?? "").trim();
  if (!dados.success) return { mensagem: dados.error.issues[0]?.message ?? "Confira o e-mail e a senha.", email };

  const supabase = await criarClienteServidor();
  if (!supabase) return { mensagem: "O login ainda não está configurado neste ambiente.", email };

  const { error } = await supabase.auth.signInWithPassword({ email: dados.data.email, password: dados.data.senha });
  if (error) {
    if (error.status === 429) return { mensagem: "Muitas tentativas. Aguarde um minuto e tente de novo.", email };
    if (error.code !== "invalid_credentials") console.error("[entrar] senha recusada", error.code ?? error.message);
    return {
      mensagem:
        "E-mail ou senha incorretos. Se você ainda não criou uma senha, ou esqueceu, toque em “Primeira vez ou esqueceu a senha?”.",
      email,
    };
  }
  redirect(caminhoSeguro(String(formulario.get("destino") ?? "/")));
}

const novaSenhaSchema = z
  .object({
    senha: z
      .string()
      .min(8, "A senha precisa ter pelo menos 8 caracteres.")
      .max(72, "A senha pode ter no máximo 72 caracteres."),
    confirmacao: z.string(),
  })
  .refine((d) => d.senha === d.confirmacao, { message: "As duas senhas não são iguais. Digite de novo." });

export async function definirSenha(_anterior: EstadoSenha, formulario: FormData): Promise<EstadoSenha> {
  const dados = novaSenhaSchema.safeParse({
    senha: String(formulario.get("senha") ?? ""),
    confirmacao: String(formulario.get("confirmacao") ?? ""),
  });
  if (!dados.success) return { mensagem: dados.error.issues[0]?.message ?? "Confira a senha." };

  const supabase = await criarClienteServidor();
  if (!supabase) return { mensagem: "O login ainda não está configurado neste ambiente." };

  const { error } = await supabase.auth.updateUser({ password: dados.data.senha });
  // Repetir a senha atual não é problema: ela continua valendo.
  if (error && error.code !== "same_password") {
    if (error.code === "weak_password") return { mensagem: "Essa senha é muito fácil. Misture letras e números." };
    if (error.status === 401 || error.code === "session_not_found" || error.code === "reauthentication_needed") {
      return { mensagem: "Sua entrada expirou. Volte em Entrar e peça um novo código." };
    }
    console.error("[entrar] falha ao salvar senha", error.code ?? error.message);
    return { mensagem: "Não foi possível salvar a senha agora. Tente de novo em instantes." };
  }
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

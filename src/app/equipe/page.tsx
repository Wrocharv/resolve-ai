import { ArrowRight, BadgeCheck, ClipboardList, Megaphone, Wallet } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { Cabecalho } from "@/components/cabecalho";
import { usoDeHoje } from "@/lib/ai/protecao";
import { painelConvites } from "@/lib/convites/dados";
import { painelFornecedores, painelTaxas } from "@/lib/equipe/dados";
import { pedidosDaEquipe } from "@/lib/equipe/pedidos-dados";
import { reais } from "@/lib/propostas/formato";
import { acessoEquipe } from "./acesso";

export const metadata: Metadata = { title: "Painel da equipe" };

async function Resumo() {
  const acesso = await acessoEquipe("/equipe");
  if ("aviso" in acesso) return acesso.aviso;

  let emAnalise: number, pendentes: { valor: number }[], semBusca: number, abertos: number;
  try {
    const [f, t, c, p] = await Promise.all([
      painelFornecedores(acesso.supabase, "em_analise"),
      painelTaxas(acesso.supabase, "pendente"),
      painelConvites(acesso.supabase),
      pedidosDaEquipe(),
    ]);
    abertos = p.filter((x) => x.situacao === "aberto").length;
    emAnalise = f.length;
    pendentes = t;
    semBusca = c.filter((p) => !p.buscado_em).length;
  } catch (erro) {
    console.error("[equipe] falha no resumo", erro);
    return (
      <p role="alert" className="text-danger">
        Não foi possível carregar o painel agora.
      </p>
    );
  }
  const totalPendente = pendentes.reduce((s, t) => s + t.valor, 0);
  const ia = await usoDeHoje().catch((erro) => {
    console.error("[equipe] falha ao ler o uso da IA", erro);
    return null;
  });

  const cartoes = [
    {
      href: "/equipe/pedidos",
      Icone: ClipboardList,
      titulo: "Pedidos",
      numero: abertos,
      texto: (abertos === 1 ? "pedido aberto" : "pedidos abertos") + ". Resolver ou apagar",
    },
    {
      href: "/equipe/convites",
      Icone: Megaphone,
      titulo: "Convidar prestadores",
      numero: semBusca,
      texto: semBusca === 1 ? "pedido sem busca no Google Maps" : "pedidos sem busca no Google Maps",
    },
    {
      href: "/equipe/fornecedores",
      Icone: BadgeCheck,
      titulo: "Cadastros de fornecedores",
      numero: emAnalise,
      texto: emAnalise === 1 ? "cadastro esperando análise" : "cadastros esperando análise",
    },
    {
      href: "/equipe/taxas",
      Icone: Wallet,
      titulo: "Taxas por cliente fechado",
      numero: pendentes.length,
      texto:
        (pendentes.length === 1 ? "taxa pendente" : "taxas pendentes") +
        (totalPendente > 0 ? `, ${reais.format(totalPendente)} a receber` : ""),
    },
  ];

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted">
        Você está como <strong>{acesso.papel === "admin" ? "administrador" : "moderador"}</strong>.
        {acesso.papel === "moderador" && " Você analisa cadastros; só administradores alteram taxas."}
      </p>
      {ia && (
        <p
          role={ia.alerta ? "alert" : undefined}
          className={`rounded-2xl px-4 py-3 text-sm ${ia.alerta ? "bg-warning-soft font-semibold text-warning" : "bg-surface-muted text-muted"}`}
        >
          Assistente de IA hoje: {ia.total} de {ia.limite} usos
          {ia.total >= ia.limite
            ? " — limite atingido, o assistente volta à meia-noite."
            : ia.alerta
              ? " — perto do limite do dia."
              : "."}
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        {cartoes.map(({ href, Icone, titulo, numero, texto }) => (
          <Link
            key={href}
            href={href}
            className="group rounded-3xl border border-border bg-surface p-5 shadow-sm hover:border-primary"
          >
            <Icone className="h-6 w-6 text-primary" aria-hidden="true" />
            <p className="mt-3 font-semibold">{titulo}</p>
            <p className="mt-1 text-3xl font-extrabold tracking-tight">{numero}</p>
            <p className="text-sm text-muted">{texto}</p>
            <p className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-primary">
              Abrir <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}

export default function EquipePage() {
  return (
    <>
      <Cabecalho />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-16 pt-8 sm:px-6 sm:pt-10">
        <h1 className="text-2xl font-extrabold tracking-tight">Painel da equipe</h1>
        <div className="mt-6">
          <Suspense fallback={<p className="text-muted">Carregando…</p>}>
            <Resumo />
          </Suspense>
        </div>
      </main>
    </>
  );
}

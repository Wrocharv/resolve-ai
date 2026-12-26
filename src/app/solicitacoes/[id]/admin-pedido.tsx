import { AcoesPedido } from "@/app/equipe/pedidos/acoes-pedido";
import { motivoParaNaoApagar, situacaoDoPedido, type StatusPedido } from "@/lib/equipe/pedidos";
import type { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;

/**
 * Caixa "Administração" na tela do pedido: apagar (arquivar, com volta) e restaurar.
 * Só é montada para administrador; a ação no servidor confere o papel de novo antes de gravar.
 */
export async function AdminPedido({
  supabase,
  pedido,
}: {
  supabase: Cliente;
  pedido: { id: string; resumo: string; status: StatusPedido; detalhes: unknown };
}) {
  const situacao = situacaoDoPedido(pedido.status, pedido.detalhes);
  let bloqueio: string | null = null;
  if (situacao !== "apagado") {
    const [aceitas, taxas] = await Promise.all([
      supabase.from("proposals").select("id", { count: "exact", head: true }).eq("request_id", pedido.id).eq("status", "aceita"),
      supabase.from("contact_fees").select("id", { count: "exact", head: true }).eq("request_id", pedido.id),
    ]);
    // Se não der para contar aqui, o botão aparece e o servidor faz a conferência na hora de apagar.
    if (!aceitas.error && !taxas.error) {
      bloqueio = motivoParaNaoApagar({
        status: pedido.status,
        detalhes: pedido.detalhes,
        propostasAceitas: aceitas.count ?? 0,
        taxas: taxas.count ?? 0,
      });
    }
  }

  return (
    <section aria-label="Administração" className="mt-5 rounded-2xl border border-dashed border-border p-4 text-sm">
      <p className="font-semibold">Administração</p>
      <p className="mt-0.5 text-xs text-muted">Só administradores veem esta área. Clientes e parceiros não veem.</p>
      {situacao === "apagado" && (
        <p className="mt-2 text-muted">Este pedido está apagado: não aparece para o cliente nas listas nem para os fornecedores.</p>
      )}
      <div className="mt-3">
        <AcoesPedido
          pedidoId={pedido.id}
          resumo={pedido.resumo}
          situacao={situacao}
          admin
          bloqueioApagar={bloqueio}
          somenteApagar
        />
      </div>
    </section>
  );
}

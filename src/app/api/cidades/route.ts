import { listaCompacta } from "@/lib/ibge/servidor";

/**
 * Lista oficial de municípios do IBGE para o campo de cidade ([código, nome, UF]).
 * Dado público e fixo: gerado no build e guardado em cache pelo navegador e pela CDN.
 */
export async function GET() {
  return Response.json(listaCompacta(), {
    headers: { "Cache-Control": "public, max-age=86400, s-maxage=604800, stale-while-revalidate=86400" },
  });
}

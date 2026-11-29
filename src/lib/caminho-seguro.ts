/** Aceita só caminhos internos, evitando redirecionar o usuário para outro site. */
export function caminhoSeguro(destino: string | null | undefined, padrao = "/") {
  if (!destino || !destino.startsWith("/") || destino.startsWith("//") || destino.includes("\\")) return padrao;
  return destino;
}

/**
 * Limitador de requisições em memória (janela deslizante).
 *
 * Vale por instância do servidor. Serve para desenvolvimento e piloto;
 * com várias instâncias em produção ele deve ser trocado por um contador
 * compartilhado (tabela no Postgres ou Redis) com a mesma interface.
 */
export function criarLimitador({ limite, janelaMs }: { limite: number; janelaMs: number }) {
  const acessos = new Map<string, number[]>();

  return function verificar(chave: string, agora = Date.now()) {
    const inicio = agora - janelaMs;
    const recentes = (acessos.get(chave) ?? []).filter((t) => t > inicio);
    if (recentes.length >= limite) {
      acessos.set(chave, recentes);
      const tenteEmMs = recentes[0] + janelaMs - agora;
      return { permitido: false as const, tenteEmSegundos: Math.ceil(tenteEmMs / 1000) };
    }
    recentes.push(agora);
    acessos.set(chave, recentes);
    // Evita crescer sem limite em servidores de longa duração.
    if (acessos.size > 10_000) {
      for (const [k, v] of acessos) if (v.every((t) => t <= inicio)) acessos.delete(k);
    }
    return { permitido: true as const, restantes: limite - recentes.length };
  };
}

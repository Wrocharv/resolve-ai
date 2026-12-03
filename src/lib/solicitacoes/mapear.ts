import type { Demanda } from "@/lib/ai/schema";
import { cidadeDoLocal } from "./local";

export type CategoriaRef = { id: number; nome: string; slug: string };
export type CidadeRef = { id: number; nome: string };

export function normalizar(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const PALAVRAS_IGNORADAS = new Set(["e", "de", "do", "da", "dos", "das", "conserto", "servicos", "servico"]);

function palavras(texto: string) {
  return normalizar(texto)
    .split(" ")
    .filter((p) => p.length > 2 && !PALAVRAS_IGNORADAS.has(p));
}

/**
 * Liga a categoria sugerida pela IA (texto livre) a uma categoria do catálogo.
 * Sem correspondência clara, devolve null: a sugestão fica guardada como texto
 * e a equipe classifica depois. Nunca força uma categoria errada.
 */
export function encontrarCategoria(demanda: Pick<Demanda, "categoria" | "subcategoria">, categorias: CategoriaRef[]) {
  const alvo = normalizar(`${demanda.categoria} ${demanda.subcategoria ?? ""}`);
  const exata = categorias.find((c) => normalizar(c.nome) === normalizar(demanda.categoria));
  if (exata) return exata.id;

  let melhor: { id: number; pontos: number } | null = null;
  for (const c of categorias) {
    // Aceita singular e plural: "lanche" casa com "Lanches", "doce" com "doces".
    const pontos = palavras(c.nome).filter((p) => alvo.includes(p.replace(/s$/, ""))).length;
    if (pontos > 0 && (!melhor || pontos > melhor.pontos)) melhor = { id: c.id, pontos };
  }
  return melhor?.id ?? null;
}

/**
 * Encontra a cidade ativa citada no local informado (ex.: "Centro, Rio Verde - GO").
 * Quando o local diz claramente a cidade ("Bairro, Cidade - UF"), vale só essa cidade:
 * "Rua Rio Verde, Quirinópolis - GO" não vira Rio Verde.
 */
export function encontrarCidade(localizacao: string | null, cidades: CidadeRef[]) {
  if (!localizacao) return null;
  const informada = cidadeDoLocal(localizacao);
  if (informada) return cidades.find((c) => normalizar(c.nome) === normalizar(informada.nome))?.id ?? null;
  const alvo = ` ${normalizar(localizacao)} `;
  return cidades.find((c) => alvo.includes(` ${normalizar(c.nome)} `))?.id ?? null;
}

export function demandaParaLinha(entrada: {
  demanda: Demanda;
  descricaoOriginal: string;
  organizacaoId: string;
  usuarioId: string;
  categorias: CategoriaRef[];
  cidades: CidadeRef[];
  agora?: Date;
}) {
  const { demanda: d } = entrada;
  return {
    organization_id: entrada.organizacaoId,
    criado_por: entrada.usuarioId,
    resumo: d.resumo.slice(0, 300),
    descricao_original: entrada.descricaoOriginal.slice(0, 4000),
    tipo: d.tipo,
    category_id: encontrarCategoria(d, entrada.categorias),
    categoria_sugerida: d.subcategoria ? `${d.categoria} · ${d.subcategoria}` : d.categoria,
    urgencia: d.urgencia,
    quantidade: d.quantidade && d.quantidade.valor > 0 ? d.quantidade.valor : null,
    quantidade_unidade: d.quantidade?.unidade ?? null,
    orcamento_min: d.orcamento?.minimo ?? null,
    orcamento_max: d.orcamento?.maximo ?? null,
    prazo: d.prazo,
    city_id: encontrarCidade(d.localizacao, entrada.cidades),
    bairro: null,
    modalidade: d.modalidade,
    detalhes: {
      localizacao_informada: d.localizacao,
      detalhes_tecnicos: d.detalhes_tecnicos,
      preferencias: d.preferencias,
      termo_busca: d.termo_busca?.trim().slice(0, 100) || null,
      referencia_preco:
        d.referencia_preco && d.referencia_preco.minimo > 0 && d.referencia_preco.maximo >= d.referencia_preco.minimo
          ? d.referencia_preco
          : null,
      origem: "assistente_ia",
    },
    status: "publicada" as const,
    publicada_em: (entrada.agora ?? new Date()).toISOString(),
  };
}

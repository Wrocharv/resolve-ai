import { normalizar } from "./mapear";

/**
 * Lê a cidade de um local escrito pelo cliente ou pela IA.
 * Formatos aceitos: "Bairro, Cidade - UF", "Cidade - UF", "Cidade/UF", "Cidade, UF", "Bairro, Cidade".
 * Só uma palavra solta ("Centro") é tratada como bairro: devolve null.
 */
export type CidadeInformada = { nome: string; uf: string | null };

const UF = /^[A-Za-z]{2}$/;

export function cidadeDoLocal(localizacao: string | null | undefined): CidadeInformada | null {
  const texto = (localizacao ?? "").replace(/\s+/g, " ").trim();
  if (!texto) return null;

  let uf: string | null = null;
  let resto = texto;
  // "Cidade - GO", "Cidade/GO", "Cidade (GO)"
  const comUf = resto.match(/^(.*?)(?:\s*[-–/]\s*|\s*\(\s*)([A-Za-z]{2})\s*\)?$/);
  if (comUf && comUf[1].trim()) {
    uf = comUf[2].toUpperCase();
    resto = comUf[1].trim();
  }

  const partes = resto
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  // "Cidade, GO"
  if (!uf && partes.length > 1 && UF.test(partes[partes.length - 1])) {
    uf = partes.pop()!.toUpperCase();
  }
  if (!partes.length) return null;
  // Sem UF e sem vírgula, é bairro ou texto solto: não dá para afirmar a cidade.
  if (!uf && partes.length === 1) return null;

  const nome = partes[partes.length - 1].replace(/^(cidade de|em)\s+/i, "").trim();
  if (!nome || /\d/.test(nome)) return null;
  return { nome, uf };
}

export function mesmaCidade(a: string, b: string) {
  return normalizar(a) === normalizar(b);
}

/**
 * Cidade em que a busca de prestadores deve acontecer.
 * Ordem: a cidade ligada ao pedido; senão a cidade que o cliente escreveu. Sem cidade: null (não busca).
 * A UF vem da lista do IBGE (`ufDe`), nunca de um estado fixo.
 */
export function cidadeDaBusca(
  pedido: { cidade: string | null; cidade_lat: number | null; cidade_lng: number | null },
  localizacaoInformada: string | null | undefined,
  ufDe: (nome: string, lat: number | null, lng: number | null) => string | null = () => null,
) {
  if (pedido.cidade) {
    const uf = ufDe(pedido.cidade, pedido.cidade_lat, pedido.cidade_lng);
    return { cidade: uf ? `${pedido.cidade}, ${uf}` : pedido.cidade, lat: pedido.cidade_lat, lng: pedido.cidade_lng };
  }
  const informada = cidadeDoLocal(localizacaoInformada);
  if (informada) {
    const uf = informada.uf ?? ufDe(informada.nome, null, null);
    return { cidade: uf ? `${informada.nome}, ${uf}` : informada.nome, lat: null, lng: null };
  }
  return null;
}

/**
 * Cidade pedida pelo cliente que ainda não tem fornecedores na plataforma.
 * null quando o pedido está numa cidade atendida ou quando não dá para saber a cidade.
 */
export function cidadeForaDaArea(
  cidadeDoPedido: string | null | undefined,
  localizacaoInformada: string | null | undefined,
  cidadesAtendidas: string[],
) {
  if (cidadeDoPedido) return null;
  const informada = cidadeDoLocal(localizacaoInformada);
  if (!informada) return null;
  if (cidadesAtendidas.some((c) => mesmaCidade(c, informada.nome))) return null;
  return informada;
}

import "server-only";
import { escolherPrestadores, soDaCidade, type LugarGoogle } from "./ranking";

/**
 * Busca prestadores no Google Maps (Places API "Text Search", versão nova).
 * Uma chamada por busca. Pede só os campos usados, porque o Google cobra pelos campos.
 * Chave: GOOGLE_PLACES_API_KEY (só no servidor).
 */
const URL_BUSCA = "https://places.googleapis.com/v1/places:searchText";
const CAMPOS = [
  "places.id",
  "places.displayName",
  "places.formattedAddress",
  "places.location",
  "places.rating",
  "places.userRatingCount",
  "places.internationalPhoneNumber",
  "places.googleMapsUri",
  "places.businessStatus",
].join(",");

export class BuscaNaoConfiguradaError extends Error {
  constructor() {
    super("A busca no Google Maps ainda não está configurada (falta GOOGLE_PLACES_API_KEY).");
    this.name = "BuscaNaoConfiguradaError";
  }
}

export class BuscaFalhouError extends Error {
  constructor(motivo: string) {
    super(motivo);
    this.name = "BuscaFalhouError";
  }
}

export async function buscarNoGoogle(
  entrada: { termo: string; cidade: string; lat: number | null; lng: number | null },
  opcoes: { chave?: string; fetch?: typeof fetch } = {},
) {
  const chave = opcoes.chave ?? process.env.GOOGLE_PLACES_API_KEY;
  if (!chave) throw new BuscaNaoConfiguradaError();
  const buscar = opcoes.fetch ?? fetch;

  const centro = entrada.lat != null && entrada.lng != null ? { latitude: entrada.lat, longitude: entrada.lng } : null;
  const resposta = await buscar(URL_BUSCA, {
    method: "POST",
    headers: { "Content-Type": "application/json", "X-Goog-Api-Key": chave, "X-Goog-FieldMask": CAMPOS },
    body: JSON.stringify({
      textQuery: `${entrada.termo} em ${entrada.cidade}`,
      languageCode: "pt-BR",
      regionCode: "BR",
      pageSize: 20,
      ...(centro ? { locationBias: { circle: { center: centro, radius: 30_000 } } } : {}),
    }),
    signal: AbortSignal.timeout(15_000),
  });
  if (!resposta.ok) {
    const corpo = await resposta.text().catch(() => "");
    console.error("[google] busca falhou", resposta.status, corpo.slice(0, 300));
    if (resposta.status === 403 || resposta.status === 401) {
      throw new BuscaFalhouError("O Google recusou a chave. Confira se a Places API (New) está ativada no projeto.");
    }
    if (resposta.status === 429) throw new BuscaFalhouError("Limite de buscas do Google atingido. Tente mais tarde.");
    throw new BuscaFalhouError("O Google não respondeu agora. Tente de novo.");
  }
  const dados = (await resposta.json()) as { places?: LugarGoogle[] };
  // Só quem está na cidade pedida: o Google mistura cidades vizinhas quando a cidade tem poucas lojas.
  const nomeCidade = entrada.cidade.split(",")[0];
  return escolherPrestadores(soDaCidade(dados.places ?? [], nomeCidade), centro);
}

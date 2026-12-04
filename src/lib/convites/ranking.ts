/** Lugar como o Google devolve (só os campos pedidos). */
export type LugarGoogle = {
  id: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  location?: { latitude: number; longitude: number };
  rating?: number;
  userRatingCount?: number;
  internationalPhoneNumber?: string;
  googleMapsUri?: string;
  businessStatus?: string;
};

export type PrestadorEncontrado = {
  place_id: string;
  nome: string;
  telefone: string | null;
  endereco: string | null;
  nota: number | null;
  avaliacoes: number | null;
  distancia_km: number | null;
  maps_url: string | null;
};

export const MAXIMO_PRESTADORES = 10;

/** "+55 64 99999-0001" vira "5564999990001". Só números brasileiros. */
export function telefoneInternacional(numero: string | undefined) {
  const digitos = (numero ?? "").replace(/\D/g, "");
  return /^55\d{10,11}$/.test(digitos) ? digitos : null;
}

export function distanciaKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLng = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.sqrt(h));
}

/**
 * Nota que pesa a avaliação e quanta gente avaliou: 4,7 com 200 avaliações vem antes
 * de 5,0 com 2. Sem avaliação conta como 3,5 com peso pequeno. Longe perde um pouco.
 */
export function pontuacao(p: Pick<PrestadorEncontrado, "nota" | "avaliacoes" | "distancia_km">) {
  const nota = p.nota ?? 3.5;
  const confianca = Math.log10(1 + (p.avaliacoes ?? 0));
  const distancia = Math.min(p.distancia_km ?? 10, 50);
  return nota * (1 + confianca) - distancia * 0.05;
}

/** Fica com quem está funcionando e tem telefone celular ou fixo do Brasil, os 10 melhores. */
export function escolherPrestadores(
  lugares: LugarGoogle[],
  centro: { latitude: number; longitude: number } | null,
): PrestadorEncontrado[] {
  return lugares
    .filter((l) => l.id && l.businessStatus !== "CLOSED_PERMANENTLY" && l.businessStatus !== "CLOSED_TEMPORARILY")
    .map((l) => ({
      place_id: l.id,
      nome: (l.displayName?.text ?? "Sem nome").slice(0, 200),
      telefone: telefoneInternacional(l.internationalPhoneNumber),
      endereco: l.formattedAddress?.slice(0, 300) ?? null,
      nota: typeof l.rating === "number" ? Math.round(l.rating * 10) / 10 : null,
      avaliacoes: typeof l.userRatingCount === "number" ? l.userRatingCount : null,
      distancia_km: centro && l.location ? Math.round(distanciaKm(centro, l.location) * 10) / 10 : null,
      maps_url: l.googleMapsUri?.startsWith("https://") ? l.googleMapsUri : null,
    }))
    .filter((p) => p.telefone)
    .sort((a, b) => pontuacao(b) - pontuacao(a))
    .slice(0, MAXIMO_PRESTADORES);
}

function semAcento(texto: string) {
  return ` ${texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim()} `;
}

/**
 * Fica só com os lugares cujo endereço do Google cita a cidade pedida.
 * Sem isso, "loja de tintas em Quirinópolis" trazia lojas de Rio Verde e de outras cidades.
 */
export function soDaCidade(lugares: LugarGoogle[], cidade: string) {
  const alvo = semAcento(cidade);
  if (!alvo.trim()) return lugares;
  return lugares.filter((l) => l.formattedAddress && semAcento(l.formattedAddress).includes(alvo));
}

/** Celular brasileiro: 55 + DDD + 9 dígitos começando com 9. Fixo não tem WhatsApp, quase sempre. */
export function pareceCelular(telefone: string) {
  return /^55\d{2}9\d{8}$/.test(telefone);
}

export function mensagemConvite(entrada: { nome: string; resumo: string; cidade: string | null; link: string }) {
  const primeiroNome = entrada.nome.split(/\s+/).slice(0, 3).join(" ");
  return [
    `Olá, ${primeiroNome}! Aqui é do Resolve Aqui${entrada.cidade ? `, de ${entrada.cidade}` : ""}.`,
    `Um cliente acabou de pedir: "${entrada.resumo}".`,
    `Achamos você no Google Maps. Você tem interesse em atender esse tipo de serviço?`,
    `Se tiver, faça o cadastro grátis neste link: ${entrada.link}\nDepois que a nossa equipe aprovar, você recebe o pedido e manda seu orçamento direto para o cliente.`,
    `Se não quiser receber esses avisos, é só responder SAIR.`,
  ].join("\n\n");
}

export function linkConviteWhatsApp(telefone: string, texto: string) {
  return `https://wa.me/${telefone}?text=${encodeURIComponent(texto)}`;
}

/** Aviso a um fornecedor já cadastrado: o pedido está na área dele, é só mandar a proposta. */
export function mensagemCadastrado(entrada: { nome: string; resumo: string; link: string }) {
  const primeiroNome = entrada.nome.split(/\s+/).slice(0, 3).join(" ");
  return [
    `Olá, ${primeiroNome}! Aqui é da equipe Resolve Aqui.`,
    `Chegou um pedido para você: "${entrada.resumo}".`,
    `Veja os detalhes e mande sua proposta por aqui: ${entrada.link}`,
  ].join("\n\n");
}

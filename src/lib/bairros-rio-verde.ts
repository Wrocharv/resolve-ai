/**
 * Bairros de Rio Verde - GO sugeridos quando a IA pergunta o local.
 * São só sugestões: o cliente pode escrever qualquer bairro.
 * Para acrescentar ou corrigir um bairro, edite esta lista.
 */
export const CIDADE_PADRAO = "Rio Verde - GO";

export const BAIRROS_RIO_VERDE = [
  "Centro",
  "Bairro Popular",
  "Jardim Adriana",
  "Jardim Brasília",
  "Jardim Floresta",
  "Jardim Goiás",
  "Jardim Marconal",
  "Jardim Mondale",
  "Jardim Presidente",
  "Parque Bandeirantes",
  "Parque dos Buritis",
  "Promissão",
  "Recanto do Bosque",
  "Residencial Canaã",
  "Residencial Gameleira",
  "Setor Industrial",
  "Setor Martins",
  "Setor Morada do Sol",
  "Setor Pauzanes",
  "Setor Universitário",
  "Vila Amália",
  "Vila Borges",
  "Vila Maria",
  "Vila Rocha",
  "Vila Santo Antônio",
];

function semAcento(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

const BAIRROS_CONHECIDOS = new Set(BAIRROS_RIO_VERDE.map(semAcento));

/**
 * "Centro" vira "Centro, Rio Verde - GO", mas só quando a resposta é um bairro da lista de Rio Verde.
 * Qualquer outra resposta ("Quirinópolis", "Centro de Quirinópolis") fica como o cliente escreveu:
 * antes, "Quirinópolis" virava "Quirinópolis, Rio Verde - GO" e o pedido ia para Rio Verde.
 */
export function completarLocal(resposta: string) {
  const r = resposta.trim();
  if (!r || !BAIRROS_CONHECIDOS.has(semAcento(r))) return r;
  return `${r}, ${CIDADE_PADRAO}`;
}

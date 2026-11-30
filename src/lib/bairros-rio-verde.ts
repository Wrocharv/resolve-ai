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

/**
 * "Centro" vira "Centro, Rio Verde - GO". Se a resposta já cita uma cidade
 * (tem vírgula, traço ou "Rio Verde"), fica como o cliente escreveu.
 */
export function completarLocal(resposta: string) {
  const r = resposta.trim();
  if (!r || /rio verde/i.test(r) || /,|\s-\s/.test(r)) return r;
  return `${r}, ${CIDADE_PADRAO}`;
}

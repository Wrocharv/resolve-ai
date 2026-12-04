/**
 * Municípios do Brasil (lista oficial do IBGE) e como achar a cidade que o cliente escreveu.
 * Funções puras: rodam no servidor e no navegador (a lista vem de /api/cidades).
 */

/** [código IBGE, nome, UF] — formato compacto enviado ao navegador. */
export type MunicipioCompacto = [number, string, string];

export type Municipio = { id: number; nome: string; uf: string; lat: number | null; lng: number | null };

export type ResultadoCidade =
  | { tipo: "achou"; municipio: Municipio }
  | { tipo: "ambigua"; nome: string; opcoes: Municipio[] }
  | { tipo: "nao_achou"; nome: string }
  | { tipo: "sem_cidade" };

export function semAcento(texto: string) {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[’'`´]/g, "'")
    .replace(/[^a-z0-9' ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/** "Quirinópolis - GO" */
export function rotuloCidade(m: Pick<Municipio, "nome" | "uf">) {
  return `${m.nome} - ${m.uf}`;
}

export class IndiceCidades {
  private porNome = new Map<string, Municipio[]>();
  private porId = new Map<number, Municipio>();

  constructor(readonly lista: Municipio[]) {
    for (const m of lista) {
      this.porId.set(m.id, m);
      const k = semAcento(m.nome);
      const atuais = this.porNome.get(k);
      if (atuais) atuais.push(m);
      else this.porNome.set(k, [m]);
    }
  }

  static deCompactos(lista: MunicipioCompacto[]) {
    return new IndiceCidades(lista.map(([id, nome, uf]) => ({ id, nome, uf, lat: null, lng: null })));
  }

  porCodigo(id: number) {
    return this.porId.get(id) ?? null;
  }

  /** Procura pelo nome (sem acento, sem diferença de maiúscula) e, se houver, pela UF. */
  procurar(nome: string, uf?: string | null): ResultadoCidade {
    const limpo = nome.replace(/^(cidade de|municipio de|município de|em)\s+/i, "").trim();
    if (!limpo) return { tipo: "sem_cidade" };
    const achados = this.porNome.get(semAcento(limpo)) ?? [];
    const filtrados = uf ? achados.filter((m) => m.uf === uf.toUpperCase()) : achados;
    if (filtrados.length === 1) return { tipo: "achou", municipio: filtrados[0] };
    if (filtrados.length > 1) return { tipo: "ambigua", nome: limpo, opcoes: filtrados };
    return { tipo: "nao_achou", nome: limpo };
  }

  /**
   * Lê "Cidade - UF", "Cidade/UF", "Cidade (UF)", "Cidade, UF" ou só "Cidade" (como vem do campo de cidade).
   */
  lerRotulo(texto: string): ResultadoCidade {
    const t = texto.replace(/\s+/g, " ").trim();
    if (!t) return { tipo: "sem_cidade" };
    const m = t.match(/^(.*?)(?:\s*[-–/,]\s*|\s*\(\s*)([A-Za-z]{2})\s*\)?$/);
    if (m && m[1].trim() && UFS.has(m[2].toUpperCase())) return this.procurar(m[1], m[2]);
    return this.procurar(t);
  }

  /**
   * Acha a cidade dentro de um local escrito pelo cliente ou pela IA:
   * "Bairro, Cidade - UF", "Cidade - UF", "Bairro, Cidade" ou só "Cidade".
   * Quando o local diz a cidade no fim, vale só ela ("Rua Rio Verde, Quirinópolis - GO" é Quirinópolis).
   */
  doLocal(localizacao: string | null | undefined): ResultadoCidade {
    const texto = (localizacao ?? "").replace(/\s+/g, " ").trim();
    if (!texto) return { tipo: "sem_cidade" };

    let uf: string | null = null;
    let resto = texto;
    const comUf = resto.match(/^(.*?)(?:\s*[-–/]\s*|\s*\(\s*)([A-Za-z]{2})\s*\)?$/);
    if (comUf && comUf[1].trim() && UFS.has(comUf[2].toUpperCase())) {
      uf = comUf[2].toUpperCase();
      resto = comUf[1].trim();
    }
    const partes = resto
      .split(",")
      .map((p) => p.trim())
      .filter(Boolean);
    if (!uf && partes.length > 1 && UFS.has(partes[partes.length - 1].toUpperCase())) {
      uf = partes.pop()!.toUpperCase();
    }
    if (!partes.length) return { tipo: "sem_cidade" };

    const ultima = partes[partes.length - 1];
    const resultado = this.procurar(ultima, uf);
    // Uma palavra solta que não é município ("Centro") é bairro: a cidade não foi dita.
    if (resultado.tipo === "nao_achou" && !uf && partes.length === 1) return { tipo: "sem_cidade" };
    return resultado;
  }

  /** Entre cidades de mesmo nome, a mais perto do ponto (ex.: centro gravado no banco). */
  maisPerto(nome: string, lat: number | null, lng: number | null) {
    const r = this.procurar(nome);
    if (r.tipo === "achou") return r.municipio;
    if (r.tipo !== "ambigua" || lat == null || lng == null) return null;
    const dist = (m: Municipio) => (m.lat == null || m.lng == null ? Infinity : (m.lat - lat) ** 2 + (m.lng - lng) ** 2);
    return [...r.opcoes].sort((a, b) => dist(a) - dist(b))[0] ?? null;
  }
}

export const UFS = new Set([
  "AC", "AL", "AP", "AM", "BA", "CE", "DF", "ES", "GO", "MA", "MT", "MS", "MG", "PA",
  "PB", "PR", "PE", "PI", "RJ", "RN", "RS", "RO", "RR", "SC", "SP", "SE", "TO",
]);

/** Mensagem curta para o cliente quando a cidade não fecha. */
export function mensagemCidade(r: ResultadoCidade) {
  if (r.tipo === "ambigua") {
    return `Existe ${r.nome} em mais de um estado (${r.opcoes.map((o) => o.uf).join(", ")}). Escolha a cidade com o estado.`;
  }
  if (r.tipo === "nao_achou") return `Não achamos "${r.nome}" na lista de cidades do IBGE. Confira o nome e escolha da lista.`;
  if (r.tipo === "sem_cidade") return "Informe a cidade do pedido.";
  return null;
}

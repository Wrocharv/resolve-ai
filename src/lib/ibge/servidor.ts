import "server-only";
import { criarClienteServico } from "@/lib/supabase/servico";
import { IndiceCidades, type Municipio, type MunicipioCompacto } from "./cidades";
import dados from "./municipios.json";

type Bruto = { estados: [number, string, string][]; municipios: [number, string, string, number | null, number | null][] };
const bruto = dados as unknown as Bruto;

/** Índice com os 5.571 municípios do IBGE (com o centro aproximado de cada um). */
export const CIDADES = new IndiceCidades(
  bruto.municipios.map(([id, nome, uf, lat, lng]) => ({ id, nome, uf, lat, lng })),
);

const ESTADOS = new Map(bruto.estados.map(([id, sigla, nome]) => [sigla, { id, sigla, nome }]));

export function listaCompacta(): MunicipioCompacto[] {
  return bruto.municipios.map(([id, nome, uf]) => [id, nome, uf]);
}

/** Código do estado no IBGE = 2 primeiros dígitos do código do município. */
function estadoDe(m: Municipio) {
  return ESTADOS.get(m.uf) ?? { id: Math.floor(m.id / 100000), sigla: m.uf, nome: m.uf };
}

/**
 * Garante que o município exista na tabela de cidades do banco (estado incluído), ativo.
 * O banco começou só com Rio Verde; as demais entram aqui na primeira vez que alguém usa.
 * Usa a chave de serviço do servidor e só grava dados públicos do IBGE validados pelo código.
 */
export async function garantirCidade(id: number, deps = { criarClienteServico }): Promise<Municipio | null> {
  const m = CIDADES.porCodigo(id);
  if (!m) return null;
  const supabase = deps.criarClienteServico();
  if (!supabase) throw new Error("chave de serviço ausente");

  const { data: existente, error: erroLeitura } = await supabase.from("cities").select("id, ativa").eq("id", m.id).maybeSingle();
  if (erroLeitura) throw new Error(erroLeitura.message);
  if (existente?.ativa) return m;

  if (!existente) {
    const e = estadoDe(m);
    const est = await supabase.from("states").upsert({ id: e.id, sigla: e.sigla, nome: e.nome }, { onConflict: "id", ignoreDuplicates: true });
    if (est.error) throw new Error(est.error.message);
    const cid = await supabase.from("cities").upsert(
      {
        id: m.id,
        state_id: e.id,
        nome: m.nome,
        ativa: true,
        centro: m.lat != null && m.lng != null ? `SRID=4326;POINT(${m.lng} ${m.lat})` : null,
      },
      { onConflict: "id", ignoreDuplicates: true },
    );
    if (cid.error) throw new Error(cid.error.message);
  } else {
    const upd = await supabase.from("cities").update({ ativa: true }).eq("id", m.id);
    if (upd.error) throw new Error(upd.error.message);
  }
  return m;
}

/** UF de uma cidade pelo nome; entre cidades de mesmo nome, a mais perto do ponto dado. */
export function ufDe(nome: string, lat: number | null, lng: number | null) {
  return CIDADES.maisPerto(nome, lat, lng)?.uf ?? null;
}

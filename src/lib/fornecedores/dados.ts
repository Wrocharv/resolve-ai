import "server-only";
import type { criarClienteServidor } from "@/lib/supabase/server";

type Cliente = NonNullable<Awaited<ReturnType<typeof criarClienteServidor>>>;
type Um<T> = T | T[] | null;
const primeiro = <T,>(v: Um<T>) => (Array.isArray(v) ? (v[0] ?? null) : v);

export type FornecedorDaConta = {
  id: string;
  pessoa: "fisica" | "juridica";
  nomePublico: string;
  documento: string;
  telefone: string;
  emailContato: string | null;
  descricao: string | null;
  atendeEmergencia: boolean;
  status: "em_analise" | "aprovado" | "recusado" | "suspenso";
  motivoStatus: string | null;
  criadoEm: string;
  categorias: string[];
  areas: { cidade: string; uf: string; raioKm: number }[];
};

/** Cadastro de fornecedor de uma organização da qual o usuário é proprietário (a RLS limita o resto). */
export async function fornecedorDaConta(supabase: Cliente, usuarioId: string): Promise<FornecedorDaConta | null> {
  const { data: membros, error: e1 } = await supabase
    .from("organization_members")
    .select("organization_id")
    .eq("user_id", usuarioId)
    .eq("papel", "proprietario");
  if (e1) throw new Error(e1.message);
  const orgs = (membros ?? []).map((m) => m.organization_id);
  if (!orgs.length) return null;

  const { data, error } = await supabase
    .from("suppliers")
    .select(
      "id, pessoa, nome_publico, documento, telefone, email_contato, descricao, atende_emergencia, status, motivo_status, created_at, supplier_categories(categories(nome)), supplier_areas(raio_km, cities(nome, states(sigla)))",
    )
    .in("organization_id", orgs)
    .limit(1)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;

  const categorias = (data.supplier_categories as unknown as { categories: Um<{ nome: string }> }[])
    .map((c) => primeiro(c.categories)?.nome)
    .filter((n): n is string => !!n)
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const areas = (
    data.supplier_areas as unknown as { raio_km: number; cities: Um<{ nome: string; states: Um<{ sigla: string }> }> }[]
  ).map((a) => {
    const cidade = primeiro(a.cities);
    return { cidade: cidade?.nome ?? "", uf: primeiro(cidade?.states ?? null)?.sigla ?? "", raioKm: a.raio_km };
  });

  return {
    id: data.id,
    pessoa: data.pessoa,
    nomePublico: data.nome_publico,
    documento: data.documento,
    telefone: data.telefone,
    emailContato: data.email_contato,
    descricao: data.descricao,
    atendeEmergencia: data.atende_emergencia,
    status: data.status,
    motivoStatus: data.motivo_status,
    criadoEm: data.created_at,
    categorias,
    areas,
  };
}

/** Áreas e categorias ativas, na ordem do catálogo, e cidades ativas. */
export async function catalogoParaCadastro(supabase: Cliente) {
  const [areas, cidades] = await Promise.all([
    supabase
      .from("category_areas")
      .select("id, nome, ordem, categories(id, nome, ordem, ativa)")
      .eq("ativa", true)
      .order("ordem"),
    supabase.from("cities").select("id, nome, states(sigla)").eq("ativa", true).order("nome"),
  ]);
  if (areas.error) throw new Error(areas.error.message);
  if (cidades.error) throw new Error(cidades.error.message);

  return {
    areas: (areas.data ?? [])
      .map((a) => ({
        id: a.id,
        nome: a.nome,
        categorias: ((a.categories ?? []) as { id: number; nome: string; ordem: number; ativa: boolean }[])
          .filter((c) => c.ativa)
          .sort((x, y) => x.ordem - y.ordem || x.nome.localeCompare(y.nome, "pt-BR"))
          .map(({ id, nome }) => ({ id, nome })),
      }))
      .filter((a) => a.categorias.length),
    cidades: (cidades.data ?? []).map((c) => ({
      id: c.id,
      nome: c.nome,
      uf: primeiro(c.states as unknown as Um<{ sigla: string }>)?.sigla ?? "",
    })),
  };
}

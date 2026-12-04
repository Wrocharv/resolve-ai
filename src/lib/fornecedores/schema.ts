import { z } from "zod";
import { cnpjValido, cpfValido, somenteDigitos } from "./documento";

export const RAIOS_KM = [5, 10, 20, 50, 100] as const;

export const ROTULO_SITUACAO = {
  em_analise: "Em análise",
  aprovado: "Aprovado",
  recusado: "Recusado",
  suspenso: "Suspenso",
} as const;

const opcional = (max: number) =>
  z
    .string()
    .trim()
    .max(max)
    .transform((v) => v || null)
    .nullable()
    .optional()
    .transform((v) => v ?? null);

export const cadastroFornecedorSchema = z
  .object({
    pessoa: z.enum(["fisica", "juridica"], { error: "Escolha se é pessoa física ou empresa." }),
    nomePublico: z.string().trim().min(2, "Informe o nome que os clientes vão ver.").max(120),
    documento: z.string().transform(somenteDigitos),
    telefone: z
      .string()
      .transform(somenteDigitos)
      .refine((t) => /^[0-9]{10,11}$/.test(t), "Informe o telefone com DDD, por exemplo (64) 99999-0000."),
    emailContato: opcional(160).refine((e) => e === null || z.email().safeParse(e).success, "E-mail de contato inválido."),
    descricao: opcional(1000),
    atendeEmergencia: z.boolean(),
    categorias: z.array(z.coerce.number().int().positive()).min(1, "Escolha ao menos uma categoria.").max(15),
    cidade: z.coerce.number({ error: "Escolha a cidade na lista." }).int().positive({ error: "Escolha a cidade na lista." }),
    raioKm: z.coerce.number().refine((r) => (RAIOS_KM as readonly number[]).includes(r), "Escolha a distância."),
    declaracao: z.literal(true, { error: "Confirme que as informações são verdadeiras." }),
  })
  .superRefine((d, ctx) => {
    const ok = d.pessoa === "fisica" ? cpfValido(d.documento) : cnpjValido(d.documento);
    if (!ok) {
      ctx.addIssue({
        code: "custom",
        path: ["documento"],
        message: d.pessoa === "fisica" ? "CPF inválido. Confira os números." : "CNPJ inválido. Confira os números.",
      });
    }
  });

export type CadastroFornecedor = z.output<typeof cadastroFornecedorSchema>;

/** Lê o formulário HTML no formato do esquema. */
export function lerFormularioFornecedor(f: FormData) {
  return {
    pessoa: f.get("pessoa"),
    nomePublico: f.get("nomePublico") ?? "",
    documento: f.get("documento") ?? "",
    telefone: f.get("telefone") ?? "",
    emailContato: f.get("emailContato") ?? "",
    descricao: f.get("descricao") ?? "",
    atendeEmergencia: f.get("atendeEmergencia") === "on",
    categorias: f.getAll("categorias"),
    cidade: f.get("cidade") ?? "",
    raioKm: f.get("raioKm") ?? "",
    declaracao: f.get("declaracao") === "on",
  };
}

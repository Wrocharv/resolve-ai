import { z } from "zod";

/**
 * Demanda estruturada que a IA extrai do pedido do usuário.
 *
 * Regra do produto: a IA nunca inventa fornecedores, preços ou diagnósticos.
 * Campos desconhecidos ficam `null` e viram perguntas em `perguntas`.
 */
export const TIPOS_NECESSIDADE = ["produto", "servico", "produto_e_servico", "projeto"] as const;
export const URGENCIAS = ["imediata", "hoje", "esta_semana", "este_mes", "sem_pressa"] as const;
export const MODALIDADES = ["presencial", "remoto", "entrega", "indiferente"] as const;

/** Uma pergunta da IA. Cada uma ganha o próprio campo de resposta na tela. */
export const perguntaSchema = z.object({
  texto: z.string().describe("A pergunta, curta e direta."),
  opcoes: z
    .array(z.string())
    .max(6)
    .describe(
      "De 2 a 6 respostas curtas para o cliente só tocar, quando a pergunta tem respostas comuns (ex.: tipo de cadeira: 'Plástico', 'Madeira', 'Escritório'). Vazio quando a resposta é livre (marca, modelo, medidas). Não inclua 'Outro': o cliente sempre pode escrever.",
    ),
  sobre_local: z
    .boolean()
    .describe("true quando a pergunta é sobre a cidade, o bairro ou o local do atendimento (a tela mostra o campo de cidade e depois o de bairro)."),
});

export const demandaSchema = z.object({
  resumo: z.string().describe("Uma frase curta, em português, do que o usuário precisa."),
  tipo: z.enum(TIPOS_NECESSIDADE),
  categoria: z
    .string()
    .describe("Categoria mais provável, em português, por exemplo 'Refrigeração', 'Elétrica' ou 'Desenvolvimento de aplicativos e sistemas'."),
  subcategoria: z.string().nullable(),
  urgencia: z.enum(URGENCIAS).nullable(),
  quantidade: z
    .object({ valor: z.number(), unidade: z.string() })
    .nullable()
    .describe("Somente se o usuário informou uma quantidade."),
  orcamento: z
    .object({ minimo: z.number().nullable(), maximo: z.number().nullable() })
    .nullable()
    .describe("Em reais. Somente se o usuário informou. Nunca estimar aqui."),
  prazo: z.string().nullable().describe("Prazo desejado nas palavras do usuário."),
  localizacao: z.string().nullable().describe("\"Bairro, Cidade - UF\" ou \"Cidade - UF\", só com o que foi informado. null se a cidade não foi dita."),
  modalidade: z.enum(MODALIDADES).nullable(),
  detalhes_tecnicos: z.array(z.string()).describe("Fatos técnicos informados pelo usuário ou vistos nas imagens."),
  preferencias: z.array(z.string()),
  perguntas: z
    .array(perguntaSchema)
    .max(3)
    .describe("Até 3 perguntas para completar a demanda. Vazio se já estiver completa."),
  completa: z.boolean().describe("true quando já há informação suficiente para fornecedores fazerem propostas."),
  termo_busca: z
    .string()
    .nullable()
    .describe(
      "Como alguém procuraria esse prestador no Google Maps, em poucas palavras e sem cidade. Ex.: 'conserto de geladeira'. null se o pedido não é de prestador local.",
    ),
  referencia_preco: z
    .object({
      minimo: z.number(),
      maximo: z.number(),
      observacao: z.string().describe("Uma frase curta do que faz o preço variar."),
    })
    .nullable()
    .describe(
      "Faixa aproximada, em reais, que esse serviço costuma custar na cidade do pedido, só como referência para o cliente. null quando não dá para estimar com segurança.",
    ),
  observacao_seguranca: z
    .string()
    .nullable()
    .describe("Aviso quando o caso exige serviço público de emergência (SAMU 192, Bombeiros 193, Polícia 190)."),
});

export type Demanda = z.infer<typeof demandaSchema>;
export type Pergunta = z.infer<typeof perguntaSchema>;

const MAX_IMAGEM_BYTES = 5 * 1024 * 1024;
export const TIPOS_IMAGEM = ["image/jpeg", "image/png", "image/webp"] as const;

export const imagemSchema = z.object({
  tipo: z.enum(TIPOS_IMAGEM),
  // base64 sem o prefixo data:
  dados: z
    .string()
    .regex(/^[A-Za-z0-9+/]+={0,2}$/, "Imagem inválida")
    .refine((b64) => Math.floor((b64.length * 3) / 4) <= MAX_IMAGEM_BYTES, "Imagem maior que 5 MB"),
});

export const mensagemSchema = z.object({
  papel: z.enum(["usuario", "assistente"]),
  texto: z.string().trim().min(1).max(4000),
});

export const pedidoAssistenteSchema = z.object({
  mensagens: z.array(mensagemSchema).min(1).max(20),
  imagens: z.array(imagemSchema).max(3).default([]),
});

export type PedidoAssistente = z.infer<typeof pedidoAssistenteSchema>;
export type ImagemEntrada = z.infer<typeof imagemSchema>;
export type MensagemEntrada = z.infer<typeof mensagemSchema>;

# Progresso do MVP (Fase 1)

Plano completo no [documento de arquitetura](https://claude.ai/artifact/5jL4ragntgqPr4g9NdDCW8).

| Entrega | Situação |
| --- | --- |
| 1. Fundação (Next.js, PWA, CI, migrações) | Feita |
| 2. Identidade e tela inicial | Feita, aguardando aprovação visual |
| 3. Contas e organizações (login, convites, papéis) | Banco e RLS prontos; telas e Supabase Auth pendentes |
| 4. Catálogo e geografia | Catálogo inicial e Rio Verde no banco; carga completa do IBGE pendente |
| 5. Fornecedores | Pendente |
| 6. Assistente e solicitações | Interpretação por IA pronta; publicação depende da etapa 3 |
| 7. Oportunidades, propostas e chat | Pendente |
| 8. Admin básico e prontidão | Pendente |

## 2026-11-29: fundação e tela inicial

**Implementado**
- Projeto Next.js 16 + TypeScript + Tailwind 4, modo claro e escuro, fonte Plus Jakarta Sans, ícones Lucide.
- Identidade: marca (quadrado azul com sinal de resolvido verde), paleta em tokens CSS, ícones do PWA gerados por `npm run icones`.
- PWA: manifesto, ícones 192/512 e maskable, ícone Apple.
- Tela inicial com a pergunta "O que você precisa resolver hoje?", campo de pedido, exemplos clicáveis, anexo de até 3 fotos (JPG, PNG, WebP, 5 MB cada) e ditado por voz (Web Speech API do navegador, pt-BR; o botão só aparece onde o navegador suporta).
- `POST /api/assistente`: valida a entrada, limita 10 mensagens por minuto por IP, chama a IA e devolve a demanda estruturada (tipo, categoria, urgência, quantidade, orçamento, prazo, local, modalidade, detalhes, até 3 perguntas e aviso de emergência quando cabível).
- Camada de IA com contrato `ProvedorIA` e adaptador Anthropic (Claude Opus 5.5, saída estruturada validada por Zod, fallback do servidor em caso de recusa). OpenAI ou Gemini entram como novos adaptadores.
- Banco (Supabase): perfis, organizações (pessoal, empresa, igreja, escola, associação, condomínio, rural), membros com papéis, estados, municípios com PostGIS, catálogo em três níveis, solicitações, consentimentos, auditoria, configurações da plataforma e uso de IA. RLS em todas as tabelas.
- Dados iniciais: Goiás, Rio Verde ativo, 15 categorias do piloto em 5 áreas, configurações iniciais.
- CI no GitHub Actions: lint, tipos, testes, build, testes de navegador e testes do banco.

**Testado**
- 35 testes unitários e de componente (esquemas, adaptador de IA com cliente falso, API, limitador, interface).
- 8 testes de navegador (desktop e celular): página inicial, erro real sem IA configurada, troca de tema, manifesto e ícones, entrada inválida.
- 25 testes pgTAP de acesso indevido: isolamento entre organizações, papéis, autopromoção, anônimo, admin.
- Build de produção.

**Não testado ainda**
- Chamada real à API da Anthropic (falta a chave). O adaptador foi testado com cliente falso.
- Migrações num projeto Supabase real (testadas num PostgreSQL 16 com uma simulação do schema `auth`).
- Ditado por voz em aparelhos reais (depende do navegador; Safari e Chrome suportam, Firefox não).

**Dependem de credenciais**
- `ANTHROPIC_API_KEY`: assistente de IA.
- Projeto Supabase (URL, anon key, service role key): login, gravação de solicitações.
- Google OAuth: login com Google.

**Limitações conhecidas**
- O limitador de requisições é em memória, por instância do servidor. Com várias instâncias, trocar por contador no Postgres.
- Organização sem proprietário: o banco ainda não impede que o último proprietário saia; será tratado nas telas de membros.

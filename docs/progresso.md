# Progresso do MVP (Fase 1)

Plano completo no [documento de arquitetura](https://claude.ai/artifact/5jL4ragntgqPr4g9NdDCW8).

| Entrega | Situação |
| --- | --- |
| 1. Fundação (Next.js, PWA, CI, migrações) | Feita |
| 2. Identidade e tela inicial | Feita, aguardando aprovação visual |
| 3. Contas e organizações (login, convites, papéis) | Login por e-mail, sessão e publicação prontos e testados no Supabase real; convites de membros e Google pendentes |
| 4. Catálogo e geografia | Catálogo inicial e Rio Verde no banco; carga completa do IBGE pendente |
| 5. Fornecedores | Cadastro, painel, regras de acesso e aprovação pela equipe prontos |
| 6. Assistente e solicitações | Interpretação, publicação e lista de pedidos prontas; gravação testada no Supabase real; falta testar a IA real |
| 7. Oportunidades, propostas e chat | Oportunidades, propostas, comparação e escolha prontas; chat pendente |
| 8. Admin básico e prontidão | Painel da equipe (cadastros e taxas) pronto; moderação de conteúdo, métricas e prontidão para lançar pendentes |

## 2026-11-30: IA encontra e convida prestadores (Etapa 1, grátis)

Ideia: o cliente não espera ter alguém cadastrado. A equipe busca no Google Maps quem atende na cidade, inclusive quem não está na plataforma, e convida pelo próprio WhatsApp.

**Implementado**
- A IA agora devolve, junto com o pedido, o termo para buscar no Google Maps (ex.: "conserto de geladeira") e uma faixa de preço de referência. A faixa aparece no pedido do cliente como estimativa, nunca como orçamento.
- Assim que o pedido é publicado, o servidor já busca sozinho no Google Maps (`after`, com a chave de serviço do Supabase) e deixa a lista pronta. Sem a chave do Google, não busca e não gera custo.
- Fluxo: a equipe manda a mensagem perguntando se o prestador tem interesse; quem tiver se cadastra; a equipe aprova; ao ser aprovado ele recebe os pedidos abertos da categoria e cidade e manda a proposta, que aparece para o cliente.
- Painel `/equipe/convites`: pedidos abertos dos últimos 30 dias, lista do Google Maps (pode refazer a busca com outras palavras) (Places API, Text Search) e os 10 melhores por nota, número de avaliações e distância do centro, só com telefone do Brasil.
- Botão "Enviar no WhatsApp" abre o WhatsApp de quem está usando com a mensagem pronta (pedido, link de cadastro, "responda SAIR") e marca como convidado. Também "Não tem WhatsApp" e "Respondeu SAIR" (quem sai não volta em nenhuma busca).
- O cliente vê só "Encontramos X prestadores, já chamamos Y". Nome e telefone ficam só com a equipe (RLS), para o contato passar pela plataforma e pela taxa por cliente fechado.
- Dados do Google (nome, telefone, nota) são apagados depois de 30 dias; fica só o identificador do lugar, como o Google permite.
- Migração `20261130000010_convites_prestadores`.

**Para ligar**
- Chave do Google em `GOOGLE_PLACES_API_KEY` (Vercel), com a "Places API (New)" ativada. Sem a chave o painel avisa e não busca.
- Custo: 1 chamada por busca. O Google tem cota grátis por mês; acima dela cobra por busca.

**Testado**
- 18 testes novos no banco, 134 unitários, build. IA real: "geladeira parou de gelar" volta com termo "conserto de geladeira" e faixa de R$ 100 a R$ 600.

## 2026-11-29: site publicado e login por código

- Site no ar em https://resolve-ai-five-rho.vercel.app (Vercel, plano grátis para teste; publica sozinho a cada merge em `main`).
- O link mágico do e-mail era "gasto" pelo Hotmail/Outlook, que abre os links para conferir. Agora o e-mail traz também um código e a tela de entrar pede esse código (`entrarComCodigo`, `verifyOtp` com `type: "email"`). O link continua funcionando como alternativa.
- Os modelos de e-mail do Supabase (Magic Link e Confirm signup) precisam mostrar `{{ .Token }}`.
- O e-mail grátis do Supabase manda poucas mensagens por hora; ligar um SMTP próprio (por exemplo Resend) antes de abrir ao público.

**Testado**
- 102 unitários, 18 de navegador, build. No Supabase real: o código de 8 números entra e não pode ser usado duas vezes.

## 2026-11-29: painel da equipe

Endereço: `/equipe` (aparece como "Equipe" no menu só para quem está na tabela `platform_admins`).

- **Cadastros de fornecedores** (`/equipe/fornecedores`): lista com CPF/CNPJ completo, telefone, e-mail da conta, categorias e área. Aprovar, recusar ou suspender (recusa e suspensão pedem um motivo, que o fornecedor vê). Ao aprovar, o fornecedor recebe os pedidos abertos dos últimos 30 dias.
- **Taxas por cliente fechado** (`/equipe/taxas`): taxas pendentes com o fornecedor e o pedido. Marcar como paga (com referência do Pix), dispensar ou registrar estorno. Registrar não movimenta dinheiro: é só o controle.
- Moderador analisa cadastros; só administrador altera taxas. Tudo vai para a auditoria.
- O banco confere o papel em cada função (`painel_fornecedores`, `painel_taxas`, `definir_situacao_fornecedor`); a tela só mostra a mensagem certa.

**Testado**
- 17 testes novos no banco (100 no total), 97 unitários, 18 de navegador, build.
- Teste real no Supabase (29/11, contas de teste apagadas no fim): quem não é da equipe vê o aviso; moderador aprova (o fornecedor recebe o pedido que já estava aberto), vê a taxa mas não altera; administrador marca a taxa de R$ 15 como paga e o cliente recebe o contato; suspensão com motivo aparece para o fornecedor; 3 registros na auditoria; menu cabe em 360 px.

**Atenção**
- Para entrar na equipe, a pessoa precisa ter conta no site e ser incluída em `platform_admins` (feito pelo SQL Editor até existir uma tela para isso).

## 2026-11-29: taxa por cliente fechado (preparação)

Decisão do negócio: o fornecedor paga uma taxa fixa quando o cliente o escolhe, e o contato só é liberado depois. Assim a receita não depende de o serviço ser pago pela plataforma.

**Implementado**
- Taxa por categoria (`categories.taxa_contato`) com valor padrão em `monetizacao.taxa_contato_padrao` (zero no piloto).
- Ao escolher uma proposta, o banco registra a cobrança (`contact_fees`): "dispensada" se a taxa é zero, "pendente" se não.
- O telefone do fornecedor só aparece para o cliente com a taxa paga ou dispensada. Com taxa pendente, o cliente vê um aviso e o fornecedor vê o valor a pagar.
- Só a equipe (ou o servidor, no futuro pagamento online) marca a taxa como paga, dispensada ou estornada; fica registrado na auditoria.

**Testado**
- 12 testes novos no banco (83 no total), 89 unitários, 16 de navegador, build.
- Teste real no Supabase (29/11, depois do SQL colado), com contas de teste apagadas no fim:
  - Taxa zero: cobrança "dispensada" e telefone/WhatsApp liberados ao cliente na hora.
  - Taxa de R$ 15 na categoria (ligada só durante o teste e restaurada): cobrança "pendente", telefone escondido, aviso para o cliente e valor para o fornecedor; o fornecedor não consegue marcar a própria taxa como paga; depois que a equipe marca como paga, o contato aparece.

**Atenção**
- Enquanto o pagamento online (Fase 2) não existir, se a taxa for ligada acima de zero, a equipe precisa cobrar e marcar como paga manualmente.

## 2026-11-29: oportunidades e propostas

**Implementado**
- Distribuição automática no banco: pedido publicado vira oportunidade para cada fornecedor aprovado da mesma categoria e cidade (de outra organização). Fornecedor aprovado depois recebe os pedidos ainda abertos dos últimos 30 dias.
- O fornecedor vê só o necessário para orçar (resumo, categoria, urgência, quantidade, orçamento, prazo, cidade e detalhes técnicos). Não vê nome, contato, endereço nem o texto original do cliente.
- Proposta: valor, prazo em dias, o que está incluso, forma de pagamento e validade. O banco liga a proposta ao pedido pela oportunidade, exige fornecedor aprovado e pedido aberto; o fornecedor pode ajustar ou retirar enquanto o cliente não escolheu.
- Na página do pedido, o cliente vê quantos fornecedores foram avisados e as propostas do menor para o maior preço, com selos "Menor preço" e "Mais rápido". Escolha em dois toques; as outras propostas são recusadas, o pedido fica "Contratada" e só então aparece o telefone (com link do WhatsApp) do fornecedor escolhido.
- Telas do fornecedor: "Pedidos para orçar" e detalhe com o formulário de proposta. Proprietário, administrador ou vendedor da organização podem propor.

**Testado**
- 89 testes unitários e de componente, 16 de navegador, 71 de acesso no banco (26 novos de propostas), build.

**Testado no Supabase real** (contas de teste criadas e apagadas)
- Fornecedor se cadastra, a equipe aprova no banco, cliente publica o pedido e vê "enviado para 1 fornecedor".
- Fornecedor vê o necessário para orçar e não vê endereço nem telefone que o cliente escreveu; envia proposta.
- Cliente vê a proposta sem o telefone do fornecedor; escolhe em dois toques; pedido fica "Contratada" e aparecem telefone e WhatsApp; o fornecedor vê que foi escolhido.

**Pendente**
- Chat entre cliente e fornecedor, avisos por e-mail/WhatsApp de nova oportunidade e nova proposta, comparação com IA, uso do raio em km (hoje vale a cidade).
- Pagamento pela plataforma é da Fase 2; nesta fase o pagamento é combinado direto com o fornecedor (a tela avisa).

## 2026-11-29: cadastro de fornecedores

**Implementado**
- Tabelas `suppliers`, `supplier_categories` e `supplier_areas`, com RLS: só a organização dona e a equipe veem o cadastro; visitantes não leem nada.
- O cadastro nasce "em análise". Só a equipe aprova, recusa ou suspende (gatilho no banco); trocar o CPF/CNPJ volta para análise.
- Função `cadastrar_fornecedor` grava tudo numa transação: CPF usa a organização pessoal; CNPJ cria a organização da empresa. Uma conta tem um cadastro; um CPF/CNPJ só pode ser cadastrado uma vez.
- Tela `/fornecedor/cadastro`: pessoa física ou empresa, nome, CPF/CNPJ (validado pelos dígitos), telefone, e-mail, descrição, categorias do catálogo, cidade e distância, urgências, declaração de veracidade. O formulário guarda o que foi digitado quando há erro.
- Tela `/fornecedor`: situação do cadastro e dados, com o documento mascarado.
- Link "Fornecedor" no cabeçalho e "Sou fornecedor" no rodapé.

**Testado**
- 73 testes unitários e de componente, 14 de navegador, 45 de acesso no banco (17 novos de fornecedores), build.

**Testado no Supabase real** (contas de teste criadas e apagadas)
- Conta nova vê o convite; CPF com dígito errado é recusado sem apagar o formulário; cadastro correto aparece "Em análise" com CPF mascarado, área e categoria; gravado na organização pessoal; o mesmo CPF em outra conta é recusado; visitante não lê fornecedores.
- Cabeçalho cabe em celulares de 360 px (no celular mostra só o símbolo da marca e "Pedidos").

**Pendente**
- Envio de documentos (foto do documento, alvará) e edição do cadastro.
- Tela da equipe para aprovar cadastros (entrega 8). Até lá, a aprovação é feita pela equipe direto no banco.

## 2026-11-29: teste no Supabase real

**Feito**
- Tabelas, regras de acesso e dados iniciais criados no projeto Supabase (arquivo único gerado das migrações, colado no SQL Editor; versões registradas em `supabase_migrations.schema_migrations`).
- Chave da IA aceita também pelo nome `CHAVE_IA`, para ambientes que reservam `ANTHROPIC_API_KEY`.

**Testado no Supabase real** (com contas de teste criadas e apagadas no fim)
- Cadastro cria perfil e organização pessoal automaticamente.
- Link de login cria a sessão e registra o aceite de Termos e Privacidade.
- Publicar pedido grava ligado à categoria e a Rio Verde, abre o detalhe e aparece em "Minhas solicitações".
- Outro usuário não vê nem grava pedidos alheios; visitante sem login não lê pedidos nem perfis.
- Sair encerra a sessão.

**Ainda não testado**
- IA real (a chave ainda não chega ao ambiente de testes).
- Envio do e-mail de login de verdade: depende do endereço público do site, cadastrado no Supabase.

**Limitação encontrada**
- Apagar uma conta exige apagar antes a organização e os pedidos dela (chaves sem exclusão em cascata). Será tratado na tela de exclusão de conta (LGPD).

## 2026-11-29: cadastro, login e pedidos gravados

**Implementado**
- Login sem senha por link no e-mail (Supabase Auth), com aceite obrigatório dos Termos e da Privacidade, registrado na tabela de consentimentos.
- Login com Google pronto no código; o botão só aparece com `NEXT_PUBLIC_AUTH_GOOGLE=true`, depois de configurar o provedor no Supabase.
- Renovação de sessão a cada requisição (`src/proxy.ts`) e menu de conta no cabeçalho (Entrar, Solicitações, Sair).
- Botão "Confirmar e publicar pedido" no cartão da demanda. Sem login, o pedido fica guardado no navegador, a pessoa entra e volta com ele intacto.
- O pedido é gravado pela própria conta do usuário (sujeito às regras RLS), ligado à categoria do catálogo e à cidade quando há correspondência clara; senão guarda a sugestão da IA como texto.
- Telas "Minhas solicitações" e detalhe da solicitação.
- Minutas de Termos de Uso e Política de Privacidade, marcadas como sujeitas à revisão jurídica.
- Migração de permissões explícitas: o projeto não expõe tabelas novas automaticamente, então cada papel recebe só o acesso necessário. Visitantes anônimos não têm acesso a solicitações nem perfis.

**Testado**
- 57 testes unitários e de componente, 12 de navegador, 28 de acesso no banco, build de produção.
- Build com variáveis de Supabase de teste: redirecionamento para o login e formulário verificados no navegador.

**Não testado ainda**
- Fluxo real de login e gravação num projeto Supabase (aguardando as chaves no ambiente).
- O Supabase local via Docker não pôde ser usado: a rede do ambiente bloqueia o download das imagens.

**Antes de usar em produção**
- Em Supabase > Authentication > URL Configuration, cadastrar o endereço do site e `https://<site>/auth/confirmar`.
- O e-mail padrão do Supabase tem limite baixo de envios por hora; para o piloto, configurar um provedor de e-mail (SMTP).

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

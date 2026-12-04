# Resolve Aqui

**Você tem um problema. Nós encontramos a solução.**

Plataforma brasileira de marketplace reverso com inteligência artificial: a pessoa diz o que precisa (texto, voz ou foto), a IA transforma o pedido numa demanda estruturada e fornecedores da região enviam propostas. Atende qualquer cidade do Brasil (lista oficial do IBGE).

Arquitetura e plano completo: [documento de arquitetura e plano do MVP](https://claude.ai/artifact/5jL4ragntgqPr4g9NdDCW8). Andamento: [docs/progresso.md](docs/progresso.md).

## Stack

- Next.js 16 (App Router) + React 19 + TypeScript + Tailwind CSS 4, instalável como PWA
- Supabase (PostgreSQL + PostGIS, Auth, Storage, Realtime) com regras RLS em todas as tabelas
- Camada de IA com provedores trocáveis (`src/lib/ai`), Claude como padrão
- Testes: Vitest (unidade e componentes), Playwright (navegador, desktop e celular), pgTAP (acesso indevido no banco)

## Como rodar

Requer Node 22+.

```bash
npm install
cp .env.example .env.local   # preencha ANTHROPIC_API_KEY para usar o assistente
npm run dev
```

Sem `ANTHROPIC_API_KEY`, o app funciona e o assistente mostra "IA não configurada". Ele nunca devolve respostas simuladas.

## Testes

```bash
npm run lint
npm run typecheck
npm test            # unidade e componentes
npm run build
npm run test:e2e    # navegador (sobe o app em modo produção)
npm run test:db     # migrações + RLS; requer PostgreSQL 16 com PostGIS e pgTAP
```

O GitHub Actions roda tudo isso em cada pull request (`.github/workflows/ci.yml`).

## Estrutura

```
src/app/                 páginas, API (api/assistente) e manifesto do PWA
src/components/          interface (assistente, logo, tema)
src/lib/ai/              contrato ProvedorIA, esquema da demanda, adaptador Anthropic
supabase/migrations/     esquema do banco, versionado
supabase/tests/          testes pgTAP de acesso indevido
tests/unit, tests/e2e    testes Vitest e Playwright
```

## Segurança

- Chaves de IA, banco e pagamento ficam só em variáveis de ambiente do servidor. Nunca no navegador nem no Git.
- Toda entrada é validada com Zod; a saída da IA também passa pelo esquema antes de ser usada.
- A API do assistente tem limite de requisições e de tamanho de arquivo.
- Documentos legais (Termos, Privacidade) serão minutas sujeitas à revisão jurídica antes do lançamento.

# API e conector MCP do Resolve Aqui

Dois jeitos de acessar os dados do app de fora do site, com o mesmo conjunto de ações:

- **API REST**: `https://resolveaquibr.com.br/api/v1/...`
- **Conector MCP** (para o Claude e outros assistentes): `https://resolveaquibr.com.br/api/mcp`

## Níveis de acesso

Cada nível tem a sua chave. Um nível inclui tudo dos anteriores.

| Nível | Variável na Vercel | O que pode |
|---|---|---|
| Leitura | `API_CHAVE_LEITURA` | Ver resumo, pedidos, fornecedores, categorias e taxas. Sem telefone, documento, e-mail ou endereço. |
| Escrita | `API_CHAVE_ESCRITA` | Tudo da Leitura + atualizar o atendimento de um pedido (vê endereço e entregador). |
| Administrador | `API_CHAVE_ADMIN` | Tudo + aprovar/recusar/suspender fornecedor, marcar taxa paga/dispensada/estornada, ligar/desligar categoria, ver o histórico de ações (com documento e contatos dos fornecedores). |

- Chave com menos de 32 caracteres é ignorada. Gere com `openssl rand -hex 32`.
- Sem nenhuma chave configurada, a API responde 503 (desligada).
- Toda ação que muda dados fica registrada em `audit_logs` com `acao = 'api:<nome>'`.
- Limite: 120 requisições por minuto por chave e IP; 20 tentativas erradas por minuto por IP.
- O servidor usa a `SUPABASE_SERVICE_ROLE_KEY` só depois de conferir a chave; ela nunca sai do servidor.

Para Escrita e Administrador funcionarem, aplique a migração `20261203000012_api_externa.sql`
(o servidor passa a contar como equipe nas funções do banco).

## Como enviar a chave

`Authorization: Bearer <chave>` ou `x-api-key: <chave>`.

No MCP também vale `https://resolveaquibr.com.br/api/mcp/<chave>`, para apps que não deixam
configurar cabeçalho (ex.: "Adicionar conector personalizado" do Claude). Nesse caso o endereço
inteiro é a senha: não compartilhe.

## API REST

- `GET /api/v1`: mostra o nível da chave e a lista de ações com os campos de entrada.
- Ações que só leem: `GET /api/v1/<nome>?campo=valor` ou `POST` com JSON.
- Ações que mudam dados: só `POST /api/v1/<nome>` com JSON.

```bash
curl -H "Authorization: Bearer $CHAVE" https://resolveaquibr.com.br/api/v1/resumo
curl -H "Authorization: Bearer $CHAVE" "https://resolveaquibr.com.br/api/v1/listar_pedidos?status=publicada&limite=10"
curl -X POST -H "Authorization: Bearer $CHAVE" -H "content-type: application/json" \
  -d '{"pedido_id":"<id>","etapa":"negociando","observacoes":"liguei para o cliente"}' \
  https://resolveaquibr.com.br/api/v1/atualizar_atendimento
```

Erros vêm como `{"erro": {"codigo": "...", "mensagem": "..."}}` (401 chave inválida, 403 nível
insuficiente, 400 entrada inválida, 404 não encontrado, 429 limite).

## Ações

| Nome | Nível | Faz |
|---|---|---|
| `resumo` | Leitura | Contagens de pedidos, fornecedores e taxas por situação |
| `listar_pedidos` | Leitura | `status`, `busca`, `limite` |
| `ver_pedido` | Leitura | `id`: pedido, propostas e atendimento |
| `listar_fornecedores` | Leitura | `status`, `limite` |
| `listar_categorias` | Leitura | `incluir_inativas` |
| `listar_taxas` | Leitura | `status`, `limite` |
| `atualizar_atendimento` | Escrita | `pedido_id`, `etapa` e campos opcionais; o que não for enviado fica como estava |
| `situacao_fornecedor` | Administrador | `fornecedor_id`, `status` (aprovado/recusado/suspenso), `motivo` |
| `atualizar_taxa` | Administrador | `taxa_id`, `status` (paga/dispensada/estornada), `referencia` |
| `ativar_categoria` | Administrador | `categoria_id`, `ativa` |
| `ver_auditoria` | Administrador | `entidade`, `limite` |

## MCP

Servidor sem estado, transporte Streamable HTTP com respostas JSON (sem SSE). Métodos:
`initialize`, `ping`, `tools/list` (só as ações do nível da chave) e `tools/call`.

Claude Code:

```bash
claude mcp add --transport http resolve-aqui https://resolveaquibr.com.br/api/mcp \
  --header "Authorization: Bearer $CHAVE"
```

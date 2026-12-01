import { expect, test } from "@playwright/test";

test("página inicial mostra a pergunta central e funciona sem IA configurada", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pensou? Precisou?" })).toBeVisible();

  const campo = page.getByLabel("Descreva o que você precisa");
  await page.getByRole("button", { name: "Comida" }).click();
  await expect(campo).toHaveValue("Quero uma marmita para o almoço");

  await page.getByRole("button", { name: "Continuar" }).click();
  // Sem chave configurada, o erro real aparece. Nada de resposta simulada.
  await expect(page.getByRole("alert").filter({ hasText: "ainda não está configurado" })).toBeVisible();
  await expect(page.getByText("Interpretado pela IA")).toHaveCount(0);
});

test("alterna entre modo claro e escuro", async ({ page }) => {
  await page.emulateMedia({ colorScheme: "light" });
  await page.goto("/");
  await page.getByRole("button", { name: "Usar modo escuro" }).click();
  await expect(page.locator("html")).toHaveClass(/dark/);
  await page.getByRole("button", { name: "Usar modo claro" }).click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
});

test("manifesto do PWA está disponível", async ({ request }) => {
  const resp = await request.get("/manifest.webmanifest");
  expect(resp.ok()).toBe(true);
  const manifesto = await resp.json();
  expect(manifesto.name).toBe("Resolve Aqui");
  expect(manifesto.display).toBe("standalone");
  for (const icone of manifesto.icons) {
    expect((await request.get(icone.src)).ok()).toBe(true);
  }
});

test("rejeita entrada inválida na API do assistente", async ({ request }) => {
  const resp = await request.post("/api/assistente", { data: { mensagens: [] } });
  expect(resp.status()).toBe(400);
});

test("tela de entrar avisa quando o login não está configurado", async ({ page }) => {
  await page.goto("/entrar");
  await expect(page.getByRole("heading", { name: "Entrar no Resolve Aqui" })).toBeVisible();
  await expect(page.getByText("O login ainda não está configurado neste ambiente.")).toBeVisible();
});

test("termos e privacidade aparecem como minutas", async ({ page }) => {
  for (const caminho of ["/termos", "/privacidade"]) {
    await page.goto(caminho);
    await expect(page.getByRole("note")).toContainText("Minuta sujeita à revisão jurídica");
  }
});

test("área do fornecedor avisa quando não está configurada", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Sou fornecedor" }).click();
  await expect(page.getByRole("heading", { name: "Área do fornecedor" })).toBeVisible();
  await expect(page.getByText("A área do fornecedor ainda não está configurada neste ambiente.")).toBeVisible();
});

test("pedidos para orçar avisam quando não estão configurados", async ({ page }) => {
  await page.goto("/fornecedor/oportunidades");
  await expect(page.getByRole("heading", { name: "Pedidos para orçar" })).toBeVisible();
  await expect(page.getByText("As oportunidades ainda não estão configuradas neste ambiente.")).toBeVisible();
});

test("painel da equipe avisa quando não está configurado", async ({ page }) => {
  for (const caminho of ["/equipe", "/equipe/fornecedores", "/equipe/taxas?situacao=paga"]) {
    await page.goto(caminho);
    await expect(page.getByText("O painel da equipe ainda não está configurado neste ambiente.")).toBeVisible();
  }
});

test("atalho de categoria preenche o pedido", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("button", { name: /Eletricista/ }).click();
  await expect(page.getByLabel("Descreva o que você precisa")).toHaveValue("Preciso de um eletricista");
});

test("do pedido até o botão final, com perguntas da IA", async ({ page }) => {
  const comPerguntas = {
    resumo: "Conserto de chuveiro elétrico que não esquenta",
    tipo: "servico",
    categoria: "Elétrica",
    subcategoria: "Chuveiro",
    urgencia: "hoje",
    quantidade: null,
    orcamento: null,
    prazo: "hoje",
    localizacao: null,
    modalidade: "presencial",
    detalhes_tecnicos: ["Chuveiro não esquenta"],
    preferencias: [],
    perguntas: [
      { texto: "Em qual bairro?", opcoes: [], sobre_local: true },
      { texto: "Qual a voltagem?", opcoes: ["127 V", "220 V", "Não sei"], sobre_local: false },
    ],
    completa: false,
    termo_busca: "eletricista",
    referencia_preco: null,
    observacao_seguranca: null,
  };
  const completa = { ...comPerguntas, localizacao: "Centro, Rio Verde", perguntas: [], completa: true };
  let chamadas = 0;
  await page.route("**/api/assistente", (rota) => {
    chamadas += 1;
    return rota.fulfill({ json: { demanda: chamadas === 1 ? comPerguntas : completa } });
  });

  await page.goto("/");
  await page.getByLabel("Descreva o que você precisa").fill("Meu chuveiro não esquenta");
  await page.getByRole("button", { name: "Continuar" }).click();

  await expect(page.getByRole("list", { name: "Passo 2 de 3" })).toBeVisible();
  // "Pular e enviar meu pedido" é o botão grande, sempre à vista.
  const pular = page.getByRole("button", { name: "Pular e enviar meu pedido" });
  await expect(pular).toBeInViewport();
  expect((await pular.boundingBox())?.height).toBeGreaterThanOrEqual(60);
  await page.getByRole("button", { name: "220 V" }).click();
  await page.getByRole("button", { name: "Responder e continuar" }).click();

  await expect(page.getByRole("list", { name: "Passo 3 de 3" })).toBeVisible();
  const enviar = page.getByRole("button", { name: "Enviar meu pedido" });
  await expect(enviar).toBeInViewport();
  const caixa = await enviar.boundingBox();
  expect(caixa?.height).toBeGreaterThanOrEqual(52);
});

"use client";

import { AlertTriangle, ArrowRight, Check, ImagePlus, Loader2, Mic, MicOff, RotateCcw, Send, Sparkles, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import { publicarSolicitacao } from "@/app/solicitacoes/actions";
import type { Demanda, ImagemEntrada, MensagemEntrada, Pergunta } from "@/lib/ai/schema";
import { CampoCidade } from "@/components/campo-cidade";
import { chamarAssistente, ID_CAMPO_ISCA, prepararFicha } from "@/components/chamar-assistente";
import { CampoLocal } from "@/components/campo-local";
import type { Municipio } from "@/lib/ibge/cidades";
import { camposDaDemanda, montarRespostas, textoDoAssistente } from "@/lib/demanda-format";
import { useEscrevendo } from "@/components/use-escrevendo";

const CHAVE_PENDENTE = "resolveai:pedido-pendente";

type Pendente = { demanda: Demanda; historico: MensagemEntrada[] };

function lerPendente(): Pendente | null {
  try {
    const bruto = sessionStorage.getItem(CHAVE_PENDENTE);
    if (!bruto) return null;
    const pendente = JSON.parse(bruto) as Pendente;
    // Pedidos guardados antes desta versão tinham as perguntas como texto simples.
    const perguntas = (pendente.demanda.perguntas as unknown[]).map((p) =>
      typeof p === "string" ? { texto: p, opcoes: [], sobre_local: false } : (p as Pergunta),
    );
    return { ...pendente, demanda: { ...pendente.demanda, perguntas } };
  } catch {
    return null;
  }
}

function descricaoDoHistorico(historico: MensagemEntrada[]) {
  return historico
    .filter((m) => m.papel === "usuario")
    .map((m) => m.texto)
    .join("\n");
}

const EXEMPLOS = [
  "Preciso de um eletricista ainda hoje",
  "Quero uma marmita para o almoço",
  "Quero marcar um corte de cabelo amanhã",
  "Preciso de um dentista esta semana",
];

const TIPOS_ACEITOS = ["image/jpeg", "image/png", "image/webp"];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_IMAGENS = 3;

type ImagemLocal = ImagemEntrada & { id: string; nome: string; preview: string };

// Tipos mínimos da Web Speech API (não fazem parte do lib.dom padrão).
type ReconhecimentoVoz = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start(): void;
  stop(): void;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
type ConstrutorReconhecimento = new () => ReconhecimentoVoz;

function obterReconhecimento(): ConstrutorReconhecimento | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: ConstrutorReconhecimento;
    webkitSpeechRecognition?: ConstrutorReconhecimento;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

function lerComoBase64(arquivo: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const leitor = new FileReader();
    leitor.onload = () => resolve(String(leitor.result).split(",")[1] ?? "");
    leitor.onerror = () => reject(leitor.error);
    leitor.readAsDataURL(arquivo);
  });
}

/** Evento que os atalhos de categoria da página inicial usam para preencher o pedido. */
export const EVENTO_SUGESTAO = "resolveaqui:sugestao";

/** Frases que se escrevem sozinhas no campo da capa, para mostrar que dá para pedir de tudo. */
const FRASES_CAPA = [
  "Preciso de um eletricista hoje",
  "Quero uma marmita para o almoço",
  "Quero cortar o cabelo hoje",
  "Preciso de um dentista urgente",
  "Preciso de um frete para mudança",
  "Preciso que entreguem um pacote",
];

/**
 * naCapa=true: o assistente fica sobre a capa azul (exemplos e avisos em branco).
 * destaque=true: campo grande da capa, com borda azul e frases se escrevendo no lugar dos exemplos.
 */
export function Assistente({ naCapa = false, destaque = false }: { naCapa?: boolean; destaque?: boolean }) {
  const [texto, setTexto] = useState("");
  const [imagens, setImagens] = useState<ImagemLocal[]>([]);
  const [historico, setHistorico] = useState<MensagemEntrada[]>([]);
  const [demanda, setDemanda] = useState<Demanda | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);
  const [vozDisponivel, setVozDisponivel] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const reconhecimento = useRef<ReconhecimentoVoz | null>(null);
  const inputArquivo = useRef<HTMLInputElement>(null);
  const campoTexto = useRef<HTMLTextAreaElement>(null);
  const cartao = useRef<HTMLDivElement>(null);
  // true quando o pedido foi guardado para o cliente entrar na conta e ele acabou de voltar.
  const [voltouDoLogin, setVoltouDoLogin] = useState(false);
  // Passou do limite sem login: mostra o link para entrar.
  const [pedirLogin, setPedirLogin] = useState(false);

  useEffect(() => {
    prepararFicha();
  }, []);

  useEffect(() => {
    // Só depois de montar sabemos se o navegador tem reconhecimento de voz
    // e se há um pedido guardado antes de o usuário ir entrar na conta.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setVozDisponivel(obterReconhecimento() !== null);
    const pendente = lerPendente();
    if (pendente) {
      setDemanda(pendente.demanda);
      setHistorico(pendente.historico);
      setVoltouDoLogin(true);
    }
    return () => reconhecimento.current?.stop();
  }, []);

  function alternarVoz() {
    if (ouvindo) {
      reconhecimento.current?.stop();
      return;
    }
    const Construtor = obterReconhecimento();
    if (!Construtor) return;
    const rec = new Construtor();
    rec.lang = "pt-BR";
    rec.interimResults = false;
    rec.continuous = false;
    const textoInicial = texto;
    rec.onresult = (e) => {
      const falado = Array.from(e.results)
        .map((r) => r[0]?.transcript ?? "")
        .join(" ")
        .trim();
      setTexto([textoInicial, falado].filter(Boolean).join(" "));
    };
    rec.onerror = (e) => {
      setErro(
        e.error === "not-allowed"
          ? "Permita o uso do microfone no navegador para falar seu pedido."
          : "Não foi possível ouvir agora. Tente de novo ou escreva o pedido.",
      );
    };
    rec.onend = () => setOuvindo(false);
    reconhecimento.current = rec;
    setErro(null);
    setOuvindo(true);
    rec.start();
  }

  async function adicionarImagens(arquivos: FileList | null) {
    if (!arquivos) return;
    setErro(null);
    const novas: ImagemLocal[] = [];
    for (const arquivo of Array.from(arquivos)) {
      if (imagens.length + novas.length >= MAX_IMAGENS) {
        setErro(`Envie no máximo ${MAX_IMAGENS} fotos.`);
        break;
      }
      if (!TIPOS_ACEITOS.includes(arquivo.type)) {
        setErro("Use fotos em JPG, PNG ou WebP.");
        continue;
      }
      if (arquivo.size > MAX_BYTES) {
        setErro("Cada foto pode ter até 5 MB.");
        continue;
      }
      const dados = await lerComoBase64(arquivo);
      novas.push({
        id: crypto.randomUUID(),
        nome: arquivo.name,
        tipo: arquivo.type as ImagemEntrada["tipo"],
        dados,
        preview: URL.createObjectURL(arquivo),
      });
    }
    setImagens((atuais) => [...atuais, ...novas]);
    if (inputArquivo.current) inputArquivo.current.value = "";
  }

  function removerImagem(id: string) {
    setImagens((atuais) => {
      const removida = atuais.find((i) => i.id === id);
      if (removida) URL.revokeObjectURL(removida.preview);
      return atuais.filter((i) => i.id !== id);
    });
  }

  function recomecar() {
    imagens.forEach((i) => URL.revokeObjectURL(i.preview));
    setTexto("");
    setImagens([]);
    setHistorico([]);
    setDemanda(null);
    setErro(null);
    setVoltouDoLogin(false);
    try {
      sessionStorage.removeItem(CHAVE_PENDENTE);
    } catch {}
    campoTexto.current?.focus();
  }

  async function enviar(e?: React.FormEvent, respostas?: string) {
    e?.preventDefault();
    const mensagem = [respostas, texto.trim()].filter(Boolean).join("\n");
    if (!mensagem || carregando) return;

    const mensagens: MensagemEntrada[] = [...historico, { papel: "usuario", texto: mensagem }];
    setCarregando(true);
    setErro(null);
    try {
      const resp = await chamarAssistente({
        mensagens,
        imagens: imagens.map(({ tipo, dados }) => ({ tipo, dados })),
      });
      const corpo = resp.corpo;
      if (!resp.ok || !corpo?.demanda) {
        setPedirLogin(corpo?.erro?.codigo === "login_necessario");
        setErro(corpo?.erro?.mensagem ?? "Não foi possível falar com o assistente. Tente novamente.");
        return;
      }
      setPedirLogin(false);
      const nova = corpo.demanda as Demanda;
      setDemanda(nova);
      setVoltouDoLogin(false);
      setHistorico([...mensagens, { papel: "assistente", texto: textoDoAssistente(nova) }]);
      setTexto("");
    } catch {
      setErro("Sem conexão com o servidor. Verifique sua internet.");
    } finally {
      setCarregando(false);
    }
  }

  // Quando a IA responde (ou o cliente volta do login), leva a tela até o cartão
  // do pedido, para o próximo passo aparecer sem precisar procurar.
  useEffect(() => {
    if (!demanda) return;
    cartao.current?.scrollIntoView?.({ behavior: "smooth", block: "start" });
  }, [demanda]);

  useEffect(() => {
    function aoSugerir(e: Event) {
      const sugestao = (e as CustomEvent<string>).detail;
      if (typeof sugestao !== "string") return;
      setTexto(sugestao);
      campoTexto.current?.scrollIntoView({ behavior: "smooth", block: "center" });
      campoTexto.current?.focus({ preventScroll: true });
    }
    window.addEventListener(EVENTO_SUGESTAO, aoSugerir);
    return () => window.removeEventListener(EVENTO_SUGESTAO, aoSugerir);
  }, []);

  const emConversa = historico.length > 0;
  const fraseEscrita = useEscrevendo(FRASES_CAPA, destaque && !emConversa && texto === "");

  return (
    <div className="space-y-6">
      <form
        onSubmit={enviar}
        className={`rounded-3xl border bg-surface p-3 transition-shadow sm:p-4 ${
          destaque
            ? "border-2 border-primary shadow-2xl shadow-blue-600/20"
            : naCapa
              ? "border-transparent shadow-2xl shadow-blue-950/30"
              : "border-border shadow-sm focus-within:shadow-md"
        }`}
      >
        <label htmlFor="pedido" className="sr-only">
          Descreva o que você precisa
        </label>
        {/* Campo isca: invisível para pessoas; robô que preenche é barrado. */}
        <div aria-hidden="true" className="absolute -left-[9999px] h-0 w-0 overflow-hidden">
          <label htmlFor={ID_CAMPO_ISCA}>Site</label>
          <input id={ID_CAMPO_ISCA} name="site" type="text" tabIndex={-1} autoComplete="off" defaultValue="" />
        </div>
        <textarea
          id="pedido"
          ref={campoTexto}
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              void enviar();
            }
          }}
          rows={3}
          maxLength={4000}
          placeholder={
            emConversa
              ? "Quer acrescentar mais algum detalhe? Escreva aqui"
              : destaque
                ? `${fraseEscrita}|`
                : "Diga o que você precisa: um conserto, uma marmita, um dentista…"
          }
          className="block w-full resize-none bg-transparent px-3 py-2 text-base text-foreground outline-none placeholder:text-muted sm:text-lg"
        />

        {imagens.length > 0 && (
          <ul className="flex flex-wrap gap-2 px-3 pb-2" aria-label="Fotos anexadas">
            {imagens.map((img) => (
              <li key={img.id} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element -- prévia local (blob:) */}
                <img src={img.preview} alt={img.nome} className="h-16 w-16 rounded-xl object-cover" />
                <button
                  type="button"
                  onClick={() => removerImagem(img.id)}
                  className="absolute -right-1.5 -top-1.5 rounded-full bg-foreground p-0.5 text-background"
                  aria-label={`Remover ${img.nome}`}
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}

        <div className="flex items-center gap-1 px-1">
          <input
            ref={inputArquivo}
            type="file"
            accept={TIPOS_ACEITOS.join(",")}
            multiple
            className="sr-only"
            id="fotos"
            onChange={(e) => void adicionarImagens(e.target.files)}
          />
          <label
            htmlFor="fotos"
            className="cursor-pointer rounded-xl bg-surface-muted p-2.5 text-muted transition-colors hover:bg-border hover:text-foreground"
            title="Anexar foto"
          >
            <ImagePlus className="h-5 w-5" aria-hidden="true" />
            <span className="sr-only">Anexar foto</span>
          </label>

          {vozDisponivel && (
            <button
              type="button"
              onClick={alternarVoz}
              aria-pressed={ouvindo}
              className={`rounded-full p-2.5 transition-colors ${
                ouvindo ? "bg-danger-soft text-danger" : "text-muted hover:bg-surface-muted hover:text-foreground"
              }`}
              title={ouvindo ? "Parar de ouvir" : "Falar o pedido"}
            >
              {ouvindo ? <MicOff className="h-5 w-5" aria-hidden="true" /> : <Mic className="h-5 w-5" aria-hidden="true" />}
              <span className="sr-only">{ouvindo ? "Parar de ouvir" : "Falar o pedido"}</span>
            </button>
          )}

          <span className="flex-1" />

          {emConversa && (
            <button
              type="button"
              onClick={recomecar}
              className="mr-1 inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-sm text-muted hover:bg-surface-muted hover:text-foreground"
            >
              <RotateCcw className="h-4 w-4" aria-hidden="true" />
              Recomeçar
            </button>
          )}

          {emConversa && (
            <button
              type="submit"
              disabled={!texto.trim() || carregando}
              className="inline-flex h-11 items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface px-4 font-semibold text-foreground transition-colors hover:bg-surface-muted disabled:cursor-not-allowed disabled:opacity-50"
              aria-label="Acrescentar ao pedido"
            >
              {carregando ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : "Acrescentar"}
            </button>
          )}
        </div>

        {!emConversa && (
          <button
            type="submit"
            disabled={!texto.trim() || carregando}
            className="mt-3 inline-flex h-14 w-full items-center justify-center gap-2 rounded-2xl bg-cta px-5 text-lg font-extrabold text-cta-foreground shadow-md transition-colors hover:bg-cta-hover disabled:cursor-not-allowed disabled:opacity-60"
          >
            {carregando ? (
              <>
                <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                Entendendo seu pedido…
              </>
            ) : (
              <>
                Continuar
                <ArrowRight className="h-6 w-6" aria-hidden="true" />
              </>
            )}
          </button>
        )}
      </form>

      {!emConversa && (
        <p className={`-mt-3 text-center text-sm ${naCapa ? "text-white/85" : "text-muted"}`}>
          Escreva ou toque num exemplo e depois em <strong>Continuar</strong>. Você confere tudo antes de enviar.
        </p>
      )}

      {ouvindo && (
        <p className={`text-center text-sm ${naCapa ? "text-white/85" : "text-muted"}`} role="status">
          Ouvindo… fale seu pedido.
        </p>
      )}

      {erro && (
        <div role="alert" className="flex items-start gap-2 rounded-2xl bg-danger-soft px-4 py-3 text-sm text-danger">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {erro}
            {pedirLogin && (
              <>
                {" "}
                <a href="/entrar?destino=/" className="font-semibold underline">
                  Entrar na minha conta
                </a>
              </>
            )}
          </span>
        </div>
      )}

      {!emConversa && !destaque && (
        <div className={`flex flex-wrap gap-2 ${naCapa ? "" : "justify-center"}`} aria-label="Exemplos de pedidos">
          {EXEMPLOS.map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => {
                setTexto(ex);
                campoTexto.current?.focus();
              }}
              className={
                naCapa
                  ? "rounded-full border border-white/25 bg-white/10 px-3.5 py-1.5 text-sm font-medium text-white transition-colors hover:bg-white/20"
                  : "rounded-full border border-border bg-surface px-3.5 py-1.5 text-sm text-muted transition-colors hover:border-primary hover:text-foreground"
              }
            >
              {ex}
            </button>
          ))}
        </div>
      )}

      {demanda && (
        <div ref={cartao} className="scroll-mt-24">
        <CartaoDemanda
          // Novo conjunto de perguntas = campos de resposta limpos.
          key={historico.length}
          demanda={demanda}
          historico={historico}
          carregando={carregando}
          voltouDoLogin={voltouDoLogin}
          aoResponder={(respostas) => void enviar(undefined, respostas)}
        />
        </div>
      )}
    </div>
  );
}

const ETAPAS = ["Pedido", "Detalhes", "Enviar"] as const;

/** Mostra em que passo o cliente está: 1 pedido, 2 detalhes (perguntas), 3 enviar. */
function Passos({ atual }: { atual: 2 | 3 }) {
  return (
    <ol className="flex items-center gap-2 text-sm font-semibold" aria-label={`Passo ${atual} de ${ETAPAS.length}`}>
      {ETAPAS.map((nome, i) => {
        const numero = i + 1;
        const feito = numero < atual;
        const agora = numero === atual;
        return (
          <li key={nome} className="flex min-w-0 flex-1 items-center gap-1.5" aria-current={agora ? "step" : undefined}>
            <span
              className={`grid h-7 w-7 shrink-0 place-items-center rounded-full text-xs font-extrabold ${
                feito
                  ? "bg-accent text-white"
                  : agora
                    ? "bg-cta text-cta-foreground ring-4 ring-cta/30"
                    : "bg-surface-muted text-muted"
              }`}
            >
              {feito ? <Check className="h-4 w-4" aria-hidden="true" /> : numero}
            </span>
            <span className={`truncate ${agora ? "text-foreground" : "text-muted"}`}>{nome}</span>
          </li>
        );
      })}
    </ol>
  );
}

const CLASSE_BOTAO_FINAL =
  "inline-flex min-h-16 w-full items-center justify-center gap-2 rounded-2xl bg-cta px-4 py-3 text-lg font-extrabold sm:text-xl text-cta-foreground shadow-lg transition-colors hover:bg-cta-hover disabled:cursor-wait disabled:opacity-70";

function BotaoPublicar({
  demanda,
  historico,
  rotulo = "Enviar meu pedido",
  dica = "Grátis. Profissionais da sua região recebem e mandam propostas.",
}: {
  demanda: Demanda;
  historico: MensagemEntrada[];
  rotulo?: string;
  dica?: string;
}) {
  const router = useRouter();
  const [publicando, iniciar] = useTransition();
  const [erro, setErro] = useState<string | null>(null);
  // null: ainda não sabemos se falta; string: o cliente precisa informar o WhatsApp.
  const [whatsapp, setWhatsapp] = useState<string | null>(null);
  // null: a cidade veio certa; objeto: o cliente precisa escolher a cidade na lista do IBGE.
  const [cidade, setCidade] = useState<{ texto: string; municipio: Municipio | null; erro: string | null } | null>(null);

  function publicar() {
    setErro(null);
    iniciar(async () => {
      const r = await publicarSolicitacao({
        demanda,
        descricaoOriginal: descricaoDoHistorico(historico),
        ...(whatsapp !== null ? { whatsapp } : {}),
        ...(cidade?.municipio ? { cidadeIbge: cidade.municipio.id } : {}),
      });
      if (r.ok) {
        try {
          sessionStorage.removeItem(CHAVE_PENDENTE);
        } catch {}
        router.push(`/solicitacoes/${r.id}`);
        return;
      }
      if (r.motivo === "login") {
        try {
          sessionStorage.setItem(CHAVE_PENDENTE, JSON.stringify({ demanda, historico } satisfies Pendente));
        } catch {}
        router.push("/entrar?destino=/&pedido=1");
        return;
      }
      if (r.motivo === "cidade") {
        setCidade((c) => ({ texto: c?.texto ?? "", municipio: null, erro: c ? r.mensagem : null }));
        return;
      }
      if (r.motivo === "whatsapp") {
        if (whatsapp === null) setWhatsapp("");
        else setErro(r.mensagem);
        return;
      }
      setErro(r.mensagem);
    });
  }

  const conteudoBotao = publicando ? (
    <>
      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
      Enviando seu pedido…
    </>
  ) : (
    <>
      {rotulo}
      <Send className="h-6 w-6 shrink-0" aria-hidden="true" />
    </>
  );

  const mensagemErro = erro && (
    <p role="alert" className="mt-2 text-sm font-medium text-danger">
      {erro}
    </p>
  );

  if (cidade !== null && !cidade.municipio) {
    return (
      <form
        className="mt-5 rounded-2xl border-2 border-cta bg-surface-muted p-4"
        onSubmit={(e) => {
          e.preventDefault();
          if (cidade.municipio) publicar();
        }}
      >
        <p className="text-sm font-bold uppercase tracking-wide text-accent">Falta só isso</p>
        <p className="mt-1 text-lg font-bold">Em qual cidade é o pedido?</p>
        <p className="mt-0.5 text-sm text-muted">Assim ele vai para os profissionais da sua cidade.</p>
        <div className="mt-2">
          <CampoCidade
            rotulo="Cidade"
            valor={cidade.texto}
            autoFocus
            erroExterno={cidade.erro}
            aoMudar={(texto, municipio) => setCidade({ texto, municipio, erro: null })}
          />
        </div>
        <button type="submit" disabled className={`mt-4 ${CLASSE_BOTAO_FINAL}`}>
          Escolha a cidade da lista
        </button>
        {mensagemErro}
      </form>
    );
  }

  if (cidade?.municipio && whatsapp === null) {
    return (
      <div className="mt-5 rounded-2xl border-2 border-cta bg-surface-muted p-4">
        <CampoCidade
          rotulo="Cidade do pedido"
          valor={cidade.texto}
          aoMudar={(texto, municipio) => setCidade({ texto, municipio, erro: null })}
        />
        <button type="button" onClick={publicar} disabled={publicando} className={`mt-4 ${CLASSE_BOTAO_FINAL}`}>
          {conteudoBotao}
        </button>
        {mensagemErro}
      </div>
    );
  }

  if (whatsapp !== null) {
    return (
      <form
        className="mt-5 rounded-2xl border-2 border-cta bg-surface-muted p-4"
        onSubmit={(e) => {
          e.preventDefault();
          publicar();
        }}
      >
        <p className="text-sm font-bold uppercase tracking-wide text-accent">Falta só isso</p>
        <label className="mt-1 block">
          <span className="text-lg font-bold">Seu WhatsApp</span>
          <span className="mt-0.5 block text-sm text-muted">
            É por ele que a gente fala com você sobre o pedido. Só pedimos uma vez.
          </span>
          <input
            inputMode="tel"
            autoComplete="tel"
            required
            autoFocus
            value={whatsapp}
            onChange={(e) => setWhatsapp(e.target.value)}
            placeholder="(64) 99999-0000"
            className="mt-2 w-full rounded-xl border border-border bg-surface px-3.5 py-3 text-lg focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </label>
        <button type="submit" disabled={publicando} className={`mt-4 ${CLASSE_BOTAO_FINAL}`}>
          {conteudoBotao}
        </button>
        {mensagemErro}
      </form>
    );
  }

  // Botão final: fica preso no pé da tela enquanto o cartão está à vista, para não se perder no celular.
  return (
    <div className="sticky bottom-0 z-10 -mx-5 -mb-5 mt-6 rounded-b-3xl border-t border-border bg-surface/95 px-5 pb-5 pt-3 backdrop-blur sm:-mx-6 sm:-mb-6 sm:px-6 sm:pb-6">
      <button type="button" onClick={publicar} disabled={publicando} className={CLASSE_BOTAO_FINAL}>
        {conteudoBotao}
      </button>
      {mensagemErro}
      <p className="mt-2 text-center text-sm text-muted">{dica}</p>
    </div>
  );
}

function PerguntasComResposta({
  perguntas,
  respostas,
  setRespostas,
  carregando,
  aoResponder,
  localConhecido,
}: {
  perguntas: Pergunta[];
  respostas: string[];
  setRespostas: React.Dispatch<React.SetStateAction<string[]>>;
  carregando: boolean;
  aoResponder: (texto: string) => void;
  localConhecido: string | null;
}) {
  const algumaResposta = respostas.some((r) => r.trim());
  // Cidade digitada que não está na lista do IBGE: não deixa seguir até corrigir.
  const [cidadeInvalida, setCidadeInvalida] = useState(false);

  function definir(i: number, valor: string) {
    setRespostas((atuais) => atuais.map((r, j) => (j === i ? valor : r)));
  }

  function enviarRespostas(e: React.FormEvent) {
    e.preventDefault();
    if (!algumaResposta || carregando || cidadeInvalida) return;
    aoResponder(montarRespostas(perguntas, respostas));
  }

  return (
    <form onSubmit={enviarRespostas} className="mt-5 rounded-2xl bg-surface-muted p-4">
      <h3 className="text-lg font-bold">Para encontrar a melhor solução, me conta:</h3>
      <p className="mt-0.5 text-sm text-muted">
        É opcional: responda o que souber para receber propostas melhores, ou envie assim mesmo.
      </p>

      <ol className="mt-4 space-y-5">
        {perguntas.map((p, i) => {
          const id = `resposta-${i}`;
          return (
            <li key={`${i}-${p.texto}`}>
              <label htmlFor={p.sobre_local ? `${id}-cidade` : id} className="block font-medium">
                {p.texto}
              </label>

              {p.sobre_local ? (
                <CampoLocal
                  id={id}
                  pergunta={p.texto}
                  localConhecido={localConhecido}
                  aoMudar={(local, invalida) => {
                    definir(i, local);
                    setCidadeInvalida(invalida);
                  }}
                />
              ) : (
              <>
              {p.opcoes.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-2" role="group" aria-label={`Opções para: ${p.texto}`}>
                  {p.opcoes.map((op) => {
                    const marcada = respostas[i] === op;
                    return (
                      <button
                        key={op}
                        type="button"
                        aria-pressed={marcada}
                        onClick={() => definir(i, marcada ? "" : op)}
                        className={`rounded-full border px-3.5 py-2 text-sm font-medium transition-colors ${
                          marcada
                            ? "border-primary bg-primary text-primary-foreground"
                            : "border-border bg-surface text-foreground hover:border-primary"
                        }`}
                      >
                        {op}
                      </button>
                    );
                  })}
                </div>
              )}

              <input
                id={id}
                type="text"
                value={respostas[i] ?? ""}
                onChange={(e) => definir(i, e.target.value)}
                autoComplete="off"
                maxLength={500}
                placeholder={p.opcoes.length > 0 ? "Ou escreva sua resposta" : "Sua resposta"}
                className="mt-2 block w-full rounded-xl border border-border bg-surface px-3.5 py-2.5 text-base text-foreground outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
              </>
              )}
            </li>
          );
        })}
      </ol>


      {/* Secundário de propósito: o destaque é do "Pular e enviar meu pedido", logo abaixo. */}
      <button
        type="submit"
        disabled={!algumaResposta || carregando || cidadeInvalida}
        className="mt-5 inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl border-2 border-primary bg-surface px-5 font-bold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-50"
      >
        {carregando ? (
          <>
            <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
            Atualizando seu pedido…
          </>
        ) : (
          <>
            Responder e continuar
            <ArrowRight className="h-5 w-5" aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}

function CartaoDemanda({
  demanda,
  historico,
  carregando,
  voltouDoLogin,
  aoResponder,
}: {
  demanda: Demanda;
  historico: MensagemEntrada[];
  carregando: boolean;
  voltouDoLogin: boolean;
  aoResponder: (texto: string) => void;
}) {
  const campos = camposDaDemanda(demanda);
  const temPerguntas = demanda.perguntas.length > 0;
  const [respostas, setRespostas] = useState<string[]>(() => demanda.perguntas.map(() => ""));
  return (
    <section
      aria-labelledby="titulo-demanda"
      className="rounded-3xl border border-border bg-surface p-5 text-foreground shadow-lg sm:p-6"
    >
      <Passos atual={temPerguntas ? 2 : 3} />

      {voltouDoLogin && (
        <p role="status" className="mt-4 rounded-2xl bg-accent-soft px-4 py-3 font-semibold text-accent">
          Pronto, você entrou na sua conta! Agora toque em “Enviar meu pedido” para terminar.
        </p>
      )}

      <p className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-xs font-semibold text-accent">
        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
        Interpretado pela IA · confira antes de enviar
      </p>
      <h2 id="titulo-demanda" className="mt-3 text-lg font-bold">
        {demanda.resumo}
      </h2>

      {demanda.observacao_seguranca && (
        <div role="alert" className="mt-4 flex items-start gap-2 rounded-2xl bg-warning-soft px-4 py-3 text-sm text-warning">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{demanda.observacao_seguranca}</span>
        </div>
      )}

      <dl className="mt-4 grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
        {campos.map((c) => (
          <div key={c.rotulo}>
            <dt className="text-xs font-medium uppercase tracking-wide text-muted">{c.rotulo}</dt>
            <dd className="mt-0.5">{c.valor}</dd>
          </div>
        ))}
      </dl>

      {demanda.detalhes_tecnicos.length > 0 && (
        <div className="mt-4">
          <h3 className="text-xs font-medium uppercase tracking-wide text-muted">Detalhes informados</h3>
          <ul className="mt-1 list-disc space-y-0.5 pl-5">
            {demanda.detalhes_tecnicos.map((d) => (
              <li key={d}>{d}</li>
            ))}
          </ul>
        </div>
      )}

      {temPerguntas ? (
        <PerguntasComResposta
          perguntas={demanda.perguntas}
          respostas={respostas}
          setRespostas={setRespostas}
          carregando={carregando}
          aoResponder={aoResponder}
          localConhecido={demanda.localizacao}
        />
      ) : (
        <p className="mt-5 font-semibold">Está tudo certo? Então é só enviar.</p>
      )}

      <BotaoPublicar
        demanda={demanda}
        historico={historico}
        rotulo={temPerguntas ? "Pular e enviar meu pedido" : "Enviar meu pedido"}
        dica={
          temPerguntas
            ? "Pode enviar já. Responder as perguntas é opcional."
            : "Grátis. Profissionais da sua região recebem e mandam propostas."
        }
      />
    </section>
  );
}

import type { Metadata } from "next";
import { DocumentoLegal } from "@/components/documento-legal";

export const metadata: Metadata = { title: "Termos de Uso" };

export default function Termos() {
  return (
    <DocumentoLegal titulo="Termos de Uso">
      <p>
        O Resolve Aqui é uma plataforma que conecta pessoas e organizações que precisam de produtos ou serviços a
        fornecedores e profissionais que podem atendê-las. Ao usar a plataforma, você concorda com estes termos.
      </p>
      <h2>1. O que a plataforma faz</h2>
      <ul>
        <li>Ajuda você a descrever sua necessidade, com apoio de inteligência artificial.</li>
        <li>Encaminha sua solicitação a fornecedores compatíveis, que podem enviar propostas.</li>
        <li>Permite comparar propostas e conversar com fornecedores.</li>
      </ul>
      <p>
        A contratação é feita diretamente entre você e o fornecedor. A decisão final é sempre sua.
      </p>
      <h2>2. Inteligência artificial</h2>
      <p>
        As interpretações e comparações feitas pela IA são apoio à decisão. Elas podem conter erros e são
        identificadas como tal. A IA não inventa preços, fornecedores ou diagnósticos: preços vêm sempre das
        propostas enviadas pelos fornecedores.
      </p>
      <h2>3. Emergências</h2>
      <p>
        A plataforma não substitui serviços públicos de emergência. Em caso de risco à vida, à saúde ou à
        segurança, ligue para SAMU 192, Bombeiros 193 ou Polícia 190.
      </p>
      <h2>4. Responsabilidades do usuário</h2>
      <ul>
        <li>Fornecer informações verdadeiras e manter seus dados de acesso em segurança.</li>
        <li>Não publicar conteúdo ilegal, ofensivo ou enganoso.</li>
        <li>Não usar a plataforma para fraudes ou contato indevido com outros usuários.</li>
      </ul>
      <h2>5. Conta</h2>
      <p>
        Você pode excluir sua conta a qualquer momento. Alguns registros podem ser mantidos pelo prazo exigido em
        lei, conforme a Política de Privacidade.
      </p>
      <h2>6. Contato</h2>
      <p>Canal de contato: [A DEFINIR: e-mail ou canal de atendimento].</p>
    </DocumentoLegal>
  );
}

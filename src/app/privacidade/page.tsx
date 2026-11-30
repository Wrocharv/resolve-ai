import type { Metadata } from "next";
import { DocumentoLegal } from "@/components/documento-legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Privacidade() {
  return (
    <DocumentoLegal titulo="Política de Privacidade">
      <p>
        Esta política explica quais dados pessoais o Resolve Aqui trata, para quê e quais são os seus direitos, nos
        termos da Lei Geral de Proteção de Dados (Lei 13.709/2018).
      </p>
      <h2>1. Dados que coletamos</h2>
      <ul>
        <li>Cadastro: e-mail, nome e, quando necessário, telefone e CPF ou CNPJ.</li>
        <li>Solicitações: o texto, as fotos e a localização aproximada que você informar.</li>
        <li>Uso: registros técnicos de acesso, para segurança e prevenção de fraudes.</li>
      </ul>
      <h2>2. Para que usamos</h2>
      <ul>
        <li>Interpretar sua necessidade e encaminhá-la a fornecedores compatíveis.</li>
        <li>Permitir propostas, conversas e avaliações.</li>
        <li>Proteger a plataforma e cumprir obrigações legais.</li>
      </ul>
      <h2>3. Compartilhamento</h2>
      <p>
        Fornecedores veem apenas o necessário para fazer uma proposta, como a descrição do pedido, o bairro e a
        cidade. Seu nome, telefone, e-mail e endereço só são compartilhados depois que você autorizar o contato com
        um fornecedor específico.
      </p>
      <p>
        Para interpretar pedidos, o texto e as fotos são processados por um provedor de inteligência artificial
        contratado. Usamos provedores de infraestrutura (banco de dados e hospedagem) que tratam dados em nosso nome.
      </p>
      <h2>4. Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e revogar consentimentos, a
        qualquer momento.
      </p>
      <h2>5. Retenção</h2>
      <p>
        Mantemos os dados enquanto sua conta existir. Após a exclusão, dados pessoais são anonimizados, exceto
        registros que a lei obriga a guardar.
      </p>
      <h2>6. Encarregado (DPO)</h2>
      <p>Contato do encarregado a definir antes do lançamento.</p>
    </DocumentoLegal>
  );
}

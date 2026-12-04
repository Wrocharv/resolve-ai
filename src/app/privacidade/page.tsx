import type { Metadata } from "next";
import { DocumentoLegal } from "@/components/documento-legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

export default function Privacidade() {
  return (
    <DocumentoLegal titulo="Política de Privacidade">
      <p>
        Esta política explica quais dados pessoais o Resolve Aqui trata, para quê e quais são os seus direitos, nos
        termos da Lei Geral de Proteção de Dados (Lei 13.709/2018). Controlador: [A DEFINIR: razão social e CNPJ].
      </p>
      <h2>1. Dados que coletamos</h2>
      <ul>
        <li>Cadastro: e-mail, nome e, quando necessário, telefone e CPF ou CNPJ.</li>
        <li>Solicitações: o texto, as fotos e a cidade e o bairro que você informar.</li>
        <li>
          Uso: registros técnicos de acesso, para segurança e prevenção de fraudes. Para limitar o uso do assistente de
          IA e barrar robôs, guardamos um resumo cifrado do seu endereço IP (não o número) e a quantidade de usos por dia.
        </li>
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
      <h2>4. Inteligência artificial e envio de dados para fora do Brasil</h2>
      <p>
        Para entender o seu pedido, o texto que você escreve ou fala e as fotos que você anexa são enviados a um
        provedor de inteligência artificial contratado, com servidores fora do Brasil (Estados Unidos). Isso é uma
        transferência internacional de dados (art. 33 da LGPD), feita só para essa finalidade e com um provedor que
        se compromete por contrato a proteger os dados. Não coloque nas fotos ou no texto documentos, dados de saúde
        ou outros dados sensíveis.
      </p>
      <p>
        Usamos também provedores de hospedagem e de banco de dados que tratam dados em nosso nome e podem ter
        servidores fora do Brasil, inclusive nos Estados Unidos.
      </p>
      <h2>5. Busca de prestadores no Google</h2>
      <p>
        Quando você publica um pedido, procuramos no Google Maps empresas e prestadores da sua cidade que possam
        atender. Essa busca leva só o tipo de serviço e a cidade: nenhum dado seu (nome, telefone, e-mail ou texto do
        pedido) é enviado ao Google.
      </p>
      <p>
        Dos estabelecimentos encontrados, guardamos os dados públicos do perfil comercial (nome, telefone, endereço e
        nota) por até 30 dias, só para convidá-los a mandar proposta. Quem não quiser mais ser contatado pode pedir
        para sair a qualquer momento, e não volta a ser procurado.
      </p>
      <h2>6. Seus direitos</h2>
      <p>
        Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados, e revogar consentimentos, a
        qualquer momento, pelo canal do encarregado abaixo.
      </p>
      <h2>7. Retenção</h2>
      <p>
        Mantemos os dados enquanto sua conta existir. Após a exclusão, dados pessoais são anonimizados, exceto
        registros que a lei obriga a guardar.
      </p>
      <h2>8. Encarregado (DPO)</h2>
      <p>Encarregado: [A DEFINIR: nome]. Contato: [A DEFINIR: e-mail ou canal de atendimento].</p>
    </DocumentoLegal>
  );
}

/** Validação de CPF e CNPJ pelos dígitos verificadores (sem consulta externa). */

export function somenteDigitos(valor: string) {
  return valor.replace(/\D/g, "");
}

function todosIguais(d: string) {
  return /^(\d)\1+$/.test(d);
}

export function cpfValido(valor: string) {
  const d = somenteDigitos(valor);
  if (d.length !== 11 || todosIguais(d)) return false;
  const digito = (n: number) => {
    let soma = 0;
    for (let i = 0; i < n; i++) soma += Number(d[i]) * (n + 1 - i);
    const resto = (soma * 10) % 11;
    return resto === 10 ? 0 : resto;
  };
  return digito(9) === Number(d[9]) && digito(10) === Number(d[10]);
}

export function cnpjValido(valor: string) {
  const d = somenteDigitos(valor);
  if (d.length !== 14 || todosIguais(d)) return false;
  const digito = (n: number) => {
    const pesos = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const soma = pesos.reduce((t, p, i) => t + Number(d[i]) * p, 0);
    const resto = soma % 11;
    return resto < 2 ? 0 : 11 - resto;
  };
  return digito(12) === Number(d[12]) && digito(13) === Number(d[13]);
}

/** Mostra só o começo e o fim do documento (dado sensível). */
export function documentoMascarado(d: string) {
  return d.length === 11 ? `***.${d.slice(3, 6)}.***-${d.slice(9)}` : `**.${d.slice(2, 5)}.***/${d.slice(8, 12)}-**`;
}

/** CPF ou CNPJ completo com pontuação (só para a equipe, que confere o cadastro). */
export function documentoFormatado(d: string) {
  if (d.length === 11) return `${d.slice(0, 3)}.${d.slice(3, 6)}.${d.slice(6, 9)}-${d.slice(9)}`;
  if (d.length === 14) return `${d.slice(0, 2)}.${d.slice(2, 5)}.${d.slice(5, 8)}/${d.slice(8, 12)}-${d.slice(12)}`;
  return d;
}

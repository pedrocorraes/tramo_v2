// Item 300 (R4-16): máscara de CNPJ para digitação — a mesma da ficha do cliente (ClientDetails): "12.345.678/0001-90"
export const maskCNPJ = (v: string): string =>
  v.replace(/\D/g, '').slice(0, 14)
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');

const onlyDigits = (v: string): string => v.replace(/\D/g, '');

/** CPF até 11 dígitos ("123.456.789-09"); do 12º em diante, CNPJ. Para o campo que aceita os dois. */
export const maskCpfCnpj = (v: string): string => {
  const d = onlyDigits(v);
  if (d.length > 11) return maskCNPJ(d);
  return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
};

/** CPF ou CNPJ com os dígitos verificadores certos (a API confere de novo). */
export const isValidCpfCnpj = (v: string): boolean => {
  const d = onlyDigits(v);
  if ((d.length !== 11 && d.length !== 14) || /^(\d)\1+$/.test(d)) return false;
  // os dois últimos dígitos, um de cada vez; os pesos contam da direita e, no CNPJ, voltam a 2 depois do 9
  return [d.length - 1, d.length].every((pos) => {
    let sum = 0;
    let weight = 2;
    for (let i = pos - 2; i >= 0; i -= 1) {
      sum += Number(d[i]) * weight;
      weight = d.length === 14 && weight === 9 ? 2 : weight + 1;
    }
    const digit = 11 - (sum % 11);
    return (digit > 9 ? 0 : digit) === Number(d[pos - 1]);
  });
};

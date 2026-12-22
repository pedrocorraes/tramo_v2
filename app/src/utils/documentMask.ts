// Item 300 (R4-16): máscara de CNPJ para digitação — a mesma da ficha do cliente (ClientDetails): "12.345.678/0001-90"
export const maskCNPJ = (v: string): string =>
  v.replace(/\D/g, '').slice(0, 14)
    .replace(/(\d{2})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1.$2')
    .replace(/(\d{3})(\d)/, '$1/$2')
    .replace(/(\d{4})(\d)/, '$1-$2');
